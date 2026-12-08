import { randomUUID } from 'crypto';
import { PrismaClient } from '@prisma/client';
import { AuditLogService } from '../src/common/audit/audit-log.service';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { TenantScopedPrismaService } from '../src/common/prisma/tenant-scoped-prisma.service';
import { tenantContext } from '../src/common/tenant/tenant-context';
import { LedgerBooksService } from '../src/accounting/ledger-books.service';
import { LedgerPosterService } from '../src/accounting/ledger-poster.service';
import { FarmValuationService } from '../src/farm/farm-valuation.service';
import { DocumentNumbersService } from '../src/school-supplier/document-numbers.service';
import { SchoolBillingService } from '../src/school-supplier/school-billing.service';
import { SchoolLedgerService } from '../src/school-supplier/school-ledger.service';

/** A school's cheque bounces, with the bank's charge and a fee to the school, against a real Postgres with rls.sql applied. */
const hasDb = !!process.env.DATABASE_URL && !!process.env.DIRECT_URL;
const describeIfDb = hasDb ? describe : describe.skip;
jest.setTimeout(30_000);

describeIfDb('A bounced cheque and what it cost', () => {
  let owner: PrismaClient;
  let prisma: PrismaService;
  let tenant: TenantScopedPrismaService;
  let billing: SchoolBillingService;
  let poster: LedgerPosterService;
  const notifier = { notify: jest.fn().mockResolvedValue(undefined) };
  let orgId: string;
  let userId: string;
  let orgUserId: string;
  let schoolId: string;
  let paymentId: string;

  const as = <T>(fn: () => Promise<T>) => tenantContext.run({ organizationId: orgId, orgUserId, role: 'OWNER' as never }, fn);

  beforeAll(async () => {
    owner = new PrismaClient({ datasources: { db: { url: process.env.DIRECT_URL } } });
    prisma = new PrismaService();
    await prisma.onModuleInit();
    tenant = new TenantScopedPrismaService(prisma);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    billing = new SchoolBillingService(tenant, new DocumentNumbersService(), new SchoolLedgerService(), notifier as any, new AuditLogService());
    poster = new LedgerPosterService(tenant, new LedgerBooksService(), new FarmValuationService(tenant, new AuditLogService()));

    orgId = randomUUID();
    await owner.organization.create({ data: { id: orgId, name: `Bounce test ${orgId}`, industryType: 'SCHOOL_SUPPLIER' } });
    const user = await owner.user.create({ data: { email: `bounce-${randomUUID()}@example.com`, passwordHash: 'x', fullName: 'Bounce Test' } });
    userId = user.id;
    orgUserId = (await owner.orgUser.create({ data: { organizationId: orgId, userId, role: 'OWNER' } })).id;
    schoolId = (await owner.supplierSchool.create({ data: { organizationId: orgId, name: 'Uriri Mixed Secondary', phone: '254711000009' } })).id;
    const invoice = await owner.supplierInvoice.create({
      data: { organizationId: orgId, schoolId, isOpening: true, invoiceNumber: 'OB-1', issueDate: new Date('2026-11-01'), dueDate: new Date('2026-11-30'), subtotal: 25000, taxAmount: 0, total: 25000 },
    });
    paymentId = (
      await as(() => billing.recordPayment({ schoolId, amount: 25000, method: 'CHEQUE', reference: '000731', allocations: [{ invoiceId: invoice.id, amount: 25000 }] } as never))
    ).id;
  });

  afterAll(async () => {
    if (orgId) {
      await owner.auditLog.deleteMany({ where: { organizationId: orgId } });
      await owner.ledgerPosting.deleteMany({ where: { organizationId: orgId } });
      await owner.journalLine.deleteMany({ where: { organizationId: orgId } });
      await owner.journalEntry.deleteMany({ where: { organizationId: orgId } });
      await owner.supplierPaymentAllocation.deleteMany({ where: { payment: { organizationId: orgId } } });
      await owner.supplierPayment.deleteMany({ where: { organizationId: orgId } });
      await owner.supplierInvoice.deleteMany({ where: { organizationId: orgId } });
      await owner.expense.deleteMany({ where: { organizationId: orgId } });
      await owner.organization.delete({ where: { id: orgId } });
    }
    if (userId) await owner.user.delete({ where: { id: userId } });
    await owner.$disconnect();
    await prisma.onModuleDestroy?.();
  });

  it('reopens the invoice, records the bank charge and charges the school a fee', async () => {
    await as(() => poster.runPass());
    const r = await as(() => billing.bouncePayment(paymentId, { reason: 'Insufficient funds', bankCharge: 1500, fee: 2000 }));
    expect(r).toMatchObject({ status: 'BOUNCED', bouncedCheques: 1, feeInvoiceNumber: expect.stringMatching(/^INV-/) });

    const invoices = await owner.supplierInvoice.findMany({ where: { organizationId: orgId }, orderBy: { createdAt: 'asc' } });
    expect(invoices.map((i) => [Number(i.total), Number(i.amountPaid), i.bouncedPaymentId])).toEqual([
      [25000, 0, null],
      [2000, 0, paymentId],
    ]);
    const expense = await owner.expense.findFirstOrThrow({ where: { organizationId: orgId } });
    expect([expense.category, Number(expense.amount), expense.paidWith]).toEqual(['CHARGES', 1500, 'BANK']);
    expect((await owner.supplierPayment.findUniqueOrThrow({ where: { id: paymentId } })).bounceExpenseId).toBe(expense.id);
    expect(await owner.auditLog.count({ where: { organizationId: orgId, action: 'school_payment.bounced', entityId: paymentId } })).toBe(1);
    expect(notifier.notify.mock.calls.at(-1)[3]).toContain('A bounced cheque fee of KES 2000.00');

    const statement = await as(() => tenant.run((tx) => new SchoolLedgerService().statement(tx, schoolId)));
    expect(statement.closingBalance).toBe(27000);
    expect(statement.entries.map((e) => e.description)).toContainEqual(expect.stringContaining('Bounced cheque fee'));
  });

  it('posts it to the books: owed again plus the fee, the fee as other income, the bank charge out of the bank', async () => {
    const result = await as(() => poster.runPass());
    expect(result.failed).toBe(0);
    const lines = await owner.journalLine.findMany({ where: { organizationId: orgId }, include: { account: true } });
    const net = (key: string) => lines.filter((l) => l.account.systemKey === key).reduce((t, l) => t + Number(l.debit) - Number(l.credit), 0);
    expect(net('AR')).toBeCloseTo(27000);
    expect(net('OTHER_INCOME')).toBeCloseTo(-2000);
    expect(net('EXP_CHARGES')).toBeCloseTo(1500);
    expect(net('BANK')).toBeCloseTo(-1500);
    expect(net('SALES')).toBe(0);
  });
});
