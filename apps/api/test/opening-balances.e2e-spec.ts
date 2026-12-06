import { randomUUID } from 'crypto';
import { ConfigService } from '@nestjs/config';
import { PrismaClient } from '@prisma/client';
import { AuditLogService } from '../src/common/audit/audit-log.service';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { TenantScopedPrismaService } from '../src/common/prisma/tenant-scoped-prisma.service';
import { tenantContext } from '../src/common/tenant/tenant-context';
import { LedgerBooksService } from '../src/accounting/ledger-books.service';
import { LedgerPosterService } from '../src/accounting/ledger-poster.service';
import { FarmValuationService } from '../src/farm/farm-valuation.service';
import { OpeningBillsService } from '../src/purchasing/opening-bills.service';
import { DocumentNumbersService } from '../src/school-supplier/document-numbers.service';
import { SchoolOpeningService } from '../src/school-supplier/school-opening.service';

/** Opening balances brought in from a file, against a real Postgres with rls.sql applied (skips without one, like the RLS suite). */
const hasDb = !!process.env.DATABASE_URL && !!process.env.DIRECT_URL;
const describeIfDb = hasDb ? describe : describe.skip;
jest.setTimeout(30_000);

describeIfDb('Opening balances', () => {
  let owner: PrismaClient;
  let prisma: PrismaService;
  let schoolsImport: SchoolOpeningService;
  let billsImport: OpeningBillsService;
  let poster: LedgerPosterService;
  let orgId: string;
  let userId: string;
  let orgUserId: string;

  const as = <T>(fn: () => Promise<T>) => tenantContext.run({ organizationId: orgId, orgUserId, role: 'OWNER' as never }, fn);

  beforeAll(async () => {
    owner = new PrismaClient({ datasources: { db: { url: process.env.DIRECT_URL } } });
    prisma = new PrismaService();
    await prisma.onModuleInit();
    const tenant = new TenantScopedPrismaService(prisma);
    const config = { getOrThrow: () => 'test-pepper' } as unknown as ConfigService;
    schoolsImport = new SchoolOpeningService(tenant, new DocumentNumbersService(), new AuditLogService(), config);
    billsImport = new OpeningBillsService(tenant, new AuditLogService());
    poster = new LedgerPosterService(tenant, new LedgerBooksService(), new FarmValuationService(tenant, new AuditLogService()));

    orgId = randomUUID();
    await owner.organization.create({ data: { id: orgId, name: `Opening test ${orgId}`, industryType: 'SCHOOL_SUPPLIER' } });
    const user = await owner.user.create({ data: { email: `opening-${randomUUID()}@example.com`, passwordHash: 'x', fullName: 'Opening Test' } });
    userId = user.id;
    orgUserId = (await owner.orgUser.create({ data: { organizationId: orgId, userId, role: 'OWNER' } })).id;
    await owner.supplierSchool.create({ data: { organizationId: orgId, name: "St. Mary's Girls Sec. Sch.", phone: '254711000001', creditDays: 45 } });
    await owner.supplier.create({ data: { organizationId: orgId, name: 'Uriri Books Ltd', paymentTermsDays: 60 } });
  });

  afterAll(async () => {
    if (orgId) {
      await owner.auditLog.deleteMany({ where: { organizationId: orgId } });
      await owner.ledgerPosting.deleteMany({ where: { organizationId: orgId } });
      await owner.journalLine.deleteMany({ where: { organizationId: orgId } });
      await owner.journalEntry.deleteMany({ where: { organizationId: orgId } });
      await owner.supplierInvoice.deleteMany({ where: { organizationId: orgId } });
      await owner.supplierBill.deleteMany({ where: { organizationId: orgId } });
      await owner.organization.delete({ where: { id: orgId } });
    }
    if (userId) await owner.user.delete({ where: { id: userId } });
    await owner.$disconnect();
    await prisma.onModuleDestroy?.();
  });

  const schoolRows = [
    { school: 'Saint Marys Girls Secondary School', invoice_number: '881', invoice_date: '15/10/2026', amount: '45,000' },
    { school: 'Maseno Primary', phone: '0722 000 111', contact: 'Head teacher', amount: '1000' },
    { school: 'Maseno Pri.', amount: '2,500.50' },
  ];

  it('checks first without saving, then brings schools and what they owe in once', async () => {
    const dry = await as(() => schoolsImport.import({ asOf: '2026-11-30', dryRun: true, rows: schoolRows }));
    expect(dry).toMatchObject({ ok: true, summary: { rows: 3, schools: 2, newSchools: ['Maseno Primary'], total: 48500.5 } });
    expect(await owner.supplierInvoice.count({ where: { organizationId: orgId } })).toBe(0);

    const done = await as(() => schoolsImport.import({ asOf: '2026-11-30', rows: schoolRows }));
    expect(done.ok).toBe(true);
    expect('newSchoolPins' in done && done.newSchoolPins).toEqual([{ name: 'Maseno Primary', phone: '254722000111', pin: expect.stringMatching(/^\d{4}$/) }]);

    const invoices = await owner.supplierInvoice.findMany({ where: { organizationId: orgId }, include: { school: true }, orderBy: { invoiceNumber: 'asc' } });
    expect(invoices.map((i) => [i.invoiceNumber, i.school.name, Number(i.total), i.isOpening, i.saleId])).toEqual([
      ['OB-2026-0001', 'Maseno Primary', 1000, true, null],
      ['OB-2026-0002', 'Maseno Primary', 2500.5, true, null],
      ['OB-881', "St. Mary's Girls Sec. Sch.", 45000, true, null],
    ]);
    // due after the school's own credit days
    expect(invoices[2].dueDate.toISOString().slice(0, 10)).toBe('2026-11-29');
    expect(await owner.supplierSchool.count({ where: { organizationId: orgId } })).toBe(2);
    expect(await owner.auditLog.count({ where: { organizationId: orgId, action: 'school_invoice.opening_balance' } })).toBe(3);

    // the same file again: the numbered invoice is refused, nothing is doubled
    const again = await as(() => schoolsImport.import({ asOf: '2026-11-30', rows: schoolRows }));
    expect(again.ok).toBe(false);
    expect(again.errors).toEqual([expect.objectContaining({ row: 2, field: 'invoice_number' })]);
    expect(await owner.supplierSchool.count({ where: { organizationId: orgId } })).toBe(2);
  });

  it('brings in what the business owed its suppliers, matching "Limited" to "Ltd"', async () => {
    const rows = [
      { supplier: 'Uriri Books Limited', amount: '20,000', bill_date: '2026-11-01' },
      { supplier: 'Kenya Paper Mills', bill_number: 'KP-77', amount: '7,500' },
    ];
    const done = await as(() => billsImport.import({ asOf: '2026-11-30', rows }));
    expect(done).toMatchObject({ ok: true, summary: { newSuppliers: ['Kenya Paper Mills'], existingSuppliers: ['Uriri Books Ltd'], total: 27500 } });
    await as(() => billsImport.import({ asOf: '2026-11-30', rows: rows.slice(0, 1) }));
    const bills = await owner.supplierBill.findMany({ where: { organizationId: orgId }, include: { supplier: true }, orderBy: { createdAt: 'asc' } });
    expect(bills.map((b) => [b.supplier.name, b.billNumber, b.isOpening, b.dueDate.toISOString().slice(0, 10)]).sort()).toEqual([
      ['Kenya Paper Mills', 'KP-77', true, '2026-12-30'],
      ['Uriri Books Ltd', 'OPENING-1', true, '2026-12-31'],
      ['Uriri Books Ltd', 'OPENING-2', true, '2026-12-31'],
    ]);
  });

  it('posts them to the books as owed against opening balances, not as sales or stock', async () => {
    const result = await as(() => poster.runPass());
    expect(result.failed).toBe(0);
    const lines = await owner.journalLine.findMany({ where: { organizationId: orgId }, include: { account: true } });
    const net = (key: string) => lines.filter((l) => l.account.systemKey === key).reduce((t, l) => t + Number(l.debit) - Number(l.credit), 0);
    expect(net('AR')).toBeCloseTo(48500.5);
    expect(net('AP')).toBeCloseTo(-47500);
    expect(net('OPENING_BALANCE')).toBeCloseTo(-1000.5);
    expect(net('SALES')).toBe(0);
    expect(net('INVENTORY')).toBe(0);
  });
});
