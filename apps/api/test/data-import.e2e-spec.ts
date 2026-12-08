import { randomUUID } from 'crypto';
import { PrismaClient } from '@prisma/client';
import { AuditLogService } from '../src/common/audit/audit-log.service';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { TenantScopedPrismaService } from '../src/common/prisma/tenant-scoped-prisma.service';
import { tenantContext } from '../src/common/tenant/tenant-context';
import { CatalogImportService } from '../src/catalog/catalog-import.service';
import { OpeningBillsService } from '../src/purchasing/opening-bills.service';
import { CoreImportKinds } from '../src/data-import/core-kinds';
import { DataImportService } from '../src/data-import/data-import.service';
import { ModuleRegistryService } from '../src/module-registry/module-registry.service';

/** Bring in your records: the core kinds against a real Postgres with rls.sql applied (skips without one). */
const hasDb = !!process.env.DATABASE_URL && !!process.env.DIRECT_URL;
const describeIfDb = hasDb ? describe : describe.skip;
jest.setTimeout(30_000);

const csv = (text: string, extra: object = {}) => ({
  fileName: 'file.csv',
  file: Buffer.from(text).toString('base64'),
  ...extra,
});

describeIfDb('Bring in your records', () => {
  let owner: PrismaClient;
  let prisma: PrismaService;
  let service: DataImportService;
  const orgs: string[] = [];
  const users: string[] = [];
  let orgId: string;
  let orgUserId: string;
  let branchId: string;

  const as = <T>(fn: () => Promise<T>, org = orgId, ou = orgUserId) =>
    tenantContext.run(
      { organizationId: org, orgUserId: ou, role: 'OWNER' as never },
      fn,
    );

  async function newOrg(name: string) {
    const id = randomUUID();
    orgs.push(id);
    await owner.organization.create({
      data: { id, name, industryType: 'RETAIL' },
    });
    const user = await owner.user.create({
      data: {
        email: `import-${randomUUID()}@example.com`,
        passwordHash: 'x',
        fullName: name,
      },
    });
    users.push(user.id);
    const ou = await owner.orgUser.create({
      data: { organizationId: id, userId: user.id, role: 'OWNER' },
    });
    const branch = await owner.branch.create({
      data: { organizationId: id, name: 'Main' },
    });
    return { id, orgUserId: ou.id, branchId: branch.id };
  }

  beforeAll(async () => {
    owner = new PrismaClient({
      datasources: { db: { url: process.env.DIRECT_URL } },
    });
    prisma = new PrismaService();
    await prisma.onModuleInit();
    const tenant = new TenantScopedPrismaService(prisma);
    const audit = new AuditLogService();
    const core = new CoreImportKinds(
      new CatalogImportService(tenant, audit),
      new OpeningBillsService(tenant, audit),
      audit,
    );
    service = new DataImportService(
      tenant,
      new ModuleRegistryService({ on: () => undefined } as never),
      core,
      audit,
    );
    ({ id: orgId, orgUserId, branchId } = await newOrg('Uriri Duka'));
  });

  afterAll(async () => {
    for (const id of orgs) {
      await owner.auditLog.deleteMany({ where: { organizationId: id } });
      await owner.supplierBill.deleteMany({ where: { organizationId: id } });
      await owner.organization.delete({ where: { id } });
    }
    await owner.user.deleteMany({ where: { id: { in: users } } });
    await owner.$disconnect();
    await prisma.onModuleDestroy?.();
  });

  it('lists the core kinds in order, each exempt the first time', async () => {
    const kinds = await as(() => service.kinds());
    expect(kinds.map((k) => [k.kind, k.firstImportExempt])).toEqual([
      ['SUPPLIERS', true],
      ['PRODUCTS', true],
      ['CUSTOMERS', true],
      ['SUPPLIER_BALANCES', true],
    ]);
  });

  it('checks suppliers first, imports them, and refuses the same file twice', async () => {
    const file =
      'Name,Phone,KRA PIN,Payment terms days\nUriri Wholesalers Ltd,0722000111,P051234567X,45\nKisii Bakers,,,\n';
    const dry = await as(() => service.run('SUPPLIERS', csv(file)));
    expect(dry).toMatchObject({ ok: true, willCreate: { suppliers: 2 } });
    expect(
      await owner.supplier.count({ where: { organizationId: orgId } }),
    ).toBe(0);

    const done = await as(() =>
      service.run('SUPPLIERS', csv(file, { dryRun: false })),
    );
    expect(done.import).toMatchObject({
      kind: 'SUPPLIERS',
      status: 'DONE',
      created: { suppliers: 2 },
    });
    const s = await owner.supplier.findFirstOrThrow({
      where: { organizationId: orgId, name: 'Uriri Wholesalers Ltd' },
    });
    expect([s.phone, s.kraPin, s.paymentTermsDays, s.importId]).toEqual([
      '254722000111',
      'P051234567X',
      45,
      done.import!.id,
    ]);

    const again = await as(() =>
      service.run('SUPPLIERS', csv('name\nURIRI WHOLESALERS LIMITED\n')),
    );
    expect(again.problems).toEqual([
      {
        row: 2,
        field: 'name',
        message: 'This supplier is already in your suppliers',
      },
    ]);
  });

  it('brings in products with opening stock as movements, all or nothing', async () => {
    const bad =
      'product_name,sku,price,opening_stock\nExercise book,EXB-96,60,120\nPencil,,15,40\n';
    await expect(
      as(() => service.run('PRODUCTS', csv(bad, { dryRun: false }))),
    ).rejects.toThrow('problem');
    expect(
      await owner.product.count({ where: { organizationId: orgId } }),
    ).toBe(0);

    const good =
      'product_name,sku,price,cost,school_price,opening_stock\nExercise book,EXB-96,60,42,55,120\nPencil,PEN-HB,15,9,,40\n';
    const done = await as(() =>
      service.run('PRODUCTS', csv(good, { dryRun: false })),
    );
    expect(done.import!.created).toMatchObject({
      products: 2,
      options: 2,
      'opening stock rows': 2,
    });
    const variants = await owner.productVariant.findMany({
      where: { product: { organizationId: orgId } },
      orderBy: { sku: 'asc' },
    });
    expect(
      variants.map((v) => [v.sku, Number(v.price), v.schoolPrice === null ? null : Number(v.schoolPrice), v.onSchoolList]),
    ).toEqual([
      ['EXB-96', 60, 55, true],
      ['PEN-HB', 15, null, false],
    ]);
    const moves = await owner.inventoryTransaction.findMany({
      where: { branchId },
    });
    expect(
      moves.map((m) => [m.type, Number(m.quantityDelta), m.referenceId]).sort(),
    ).toEqual([
      ['ADJUSTMENT', 120, done.import!.id],
      ['ADJUSTMENT', 40, done.import!.id],
    ]);
  });

  it('undoes products: stock reversed by a movement, products archived', async () => {
    const run = await owner.dataImport.findFirstOrThrow({
      where: { organizationId: orgId, kind: 'PRODUCTS' },
    });
    const out = await as(() => service.undo(run.id, 'Wrong prices'));
    expect(out.undone).toEqual({
      'products archived': 2,
      'opening stock reversed': 2,
    });
    const items = await owner.inventoryItem.findMany({ where: { branchId } });
    expect(items.every((i) => i.quantity.isZero())).toBe(true);
    expect(
      await owner.inventoryTransaction.count({
        where: { branchId, referenceId: run.id },
      }),
    ).toBe(4);
    expect(
      await owner.product.count({
        where: { organizationId: orgId, archivedAt: null },
      }),
    ).toBe(0);
    await expect(as(() => service.undo(run.id, 'Again'))).rejects.toThrow(
      'already been undone',
    );
    expect(
      (await as(() => service.kinds())).find((k) => k.kind === 'PRODUCTS')!
        .firstImportExempt,
    ).toBe(true);
  });

  it('brings in customers, and will not undo once one has a service job', async () => {
    const done = await as(() =>
      service.run(
        'CUSTOMERS',
        csv(
          'name,phone,kra_pin\nJane Wanjiru,0712345678,\nOtieno Hardware,,A123456789B\n',
          { dryRun: false },
        ),
      ),
    );
    expect(done.import!.created).toEqual({ customers: 2 });
    const jane = await owner.customer.findFirstOrThrow({
      where: { organizationId: orgId, name: 'Jane Wanjiru' },
    });
    await owner.serviceJob.create({
      data: {
        organizationId: orgId,
        branchId,
        customerId: jane.id,
        description: 'Repair',
        createdById: orgUserId,
      },
    });
    const e = await as(() => service.undo(done.import!.id, 'Wrong list')).catch(
      (x) => x,
    );
    expect(e.getResponse()).toMatchObject({
      blockers: [
        { record: 'Customer Jane Wanjiru', reason: 'has 1 service job' },
      ],
    });
    expect(
      await owner.customer.count({ where: { organizationId: orgId } }),
    ).toBe(2);
  });

  it('brings in what is owed to suppliers as opening bills, and undo cancels them', async () => {
    const file =
      'supplier,bill_number,bill_date,amount\nUriri Wholesalers Limited,INV-2291,20/11/2026,"18,500"\nNew Supplier Co,,,2000\n';
    const noDate = await as(() => service.run('SUPPLIER_BALANCES', csv(file)));
    expect(noDate.problems[0]).toMatchObject({ field: 'as_of' });
    const done = await as(() =>
      service.run(
        'SUPPLIER_BALANCES',
        csv(file, { dryRun: false, options: { asOf: '2026-11-30' } }),
      ),
    );
    expect(done.import!.created).toEqual({ suppliers: 1, bills: 2 });
    const bills = await owner.supplierBill.findMany({
      where: { organizationId: orgId },
      include: { supplier: true },
      orderBy: { billNumber: 'asc' },
    });
    expect(
      bills.map((b) => [
        b.supplier.name,
        b.billNumber,
        Number(b.total),
        b.isOpening,
        b.importId,
      ]),
    ).toEqual([
      ['Uriri Wholesalers Ltd', 'INV-2291', 18500, true, done.import!.id],
      ['New Supplier Co', 'OPENING-1', 2000, true, done.import!.id],
    ]);
    const out = await as(() =>
      service.undo(done.import!.id, 'Balances were wrong'),
    );
    expect(out.undone).toEqual({ 'bills cancelled': 2 });
    expect(
      (
        await owner.supplierBill.findMany({ where: { organizationId: orgId } })
      ).every((b) => b.status === 'VOID'),
    ).toBe(true);
    expect(
      await owner.auditLog.count({
        where: { organizationId: orgId, action: 'data_import.undone' },
      }),
    ).toBe(2);
  });

  it('keeps every business to its own imports', async () => {
    const other = await newOrg('Rongo Duka');
    expect(await as(() => service.list(), other.id, other.orgUserId)).toEqual(
      [],
    );
    const mine = await owner.dataImport.findFirstOrThrow({
      where: { organizationId: orgId, kind: 'CUSTOMERS' },
    });
    await expect(
      as(() => service.undo(mine.id, 'Not mine'), other.id, other.orgUserId),
    ).rejects.toThrow('Import not found');
  });
});
