import { randomUUID } from 'crypto';
import { PrismaClient } from '@prisma/client';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { TenantScopedPrismaService } from '../src/common/prisma/tenant-scoped-prisma.service';
import { tenantContext } from '../src/common/tenant/tenant-context';
import { DocumentNumbersService } from '../src/school-supplier/document-numbers.service';
import { SchoolLedgerService } from '../src/school-supplier/school-ledger.service';
import { SchoolOrdersService } from '../src/school-supplier/school-orders.service';

/** A school types in items that are not on the price list; the supplier prices them and the school accepts before delivery. */
const hasDb = !!process.env.DATABASE_URL && !!process.env.DIRECT_URL;
const describeIfDb = hasDb ? describe : describe.skip;
jest.setTimeout(30_000);

describeIfDb('Items a school types in', () => {
  let owner: PrismaClient;
  let prisma: PrismaService;
  let orders: SchoolOrdersService;
  const notifier = { notify: jest.fn().mockResolvedValue(undefined), notifyStaff: jest.fn().mockResolvedValue(undefined) };
  let orgId: string;
  let otherOrgId: string;
  let userId: string;
  let orgUserId: string;
  let schoolId: string;
  let listedId: string;
  let existingId: string;
  let orderId: string;

  const as = <T>(fn: () => Promise<T>) => tenantContext.run({ organizationId: orgId, orgUserId, role: 'OWNER' as never }, fn);

  beforeAll(async () => {
    owner = new PrismaClient({ datasources: { db: { url: process.env.DIRECT_URL } } });
    prisma = new PrismaService();
    await prisma.onModuleInit();
    const tenant = new TenantScopedPrismaService(prisma);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    orders = new SchoolOrdersService(tenant, {} as any, new DocumentNumbersService(), new SchoolLedgerService(), notifier as any, { get: () => undefined } as any);

    orgId = randomUUID();
    otherOrgId = randomUUID();
    await owner.organization.create({ data: { id: orgId, name: `Typed items ${orgId}`, industryType: 'SCHOOL_SUPPLIER' } });
    await owner.organization.create({ data: { id: otherOrgId, name: `Other ${otherOrgId}`, industryType: 'SCHOOL_SUPPLIER' } });
    const user = await owner.user.create({ data: { email: `typed-${randomUUID()}@example.com`, passwordHash: 'x', fullName: 'Typed Test' } });
    userId = user.id;
    orgUserId = (await owner.orgUser.create({ data: { organizationId: orgId, userId, role: 'OWNER' } })).id;
    schoolId = (await owner.supplierSchool.create({ data: { organizationId: orgId, name: 'Uriri Mixed Secondary', phone: '254711000009' } })).id;
    const tag = randomUUID().slice(0, 6);
    listedId = (
      await owner.product.create({
        data: { organizationId: orgId, name: 'Exercise book', variants: { create: { sku: `EB-${tag}`, price: 60, schoolPrice: 55, onSchoolList: true } } },
        include: { variants: true },
      })
    ).variants[0].id;
    existingId = (
      await owner.product.create({
        data: { organizationId: orgId, name: 'Chalk box', variants: { create: { sku: `CH-${tag}`, price: 150 } } },
        include: { variants: true },
      })
    ).variants[0].id;
  });

  afterAll(async () => {
    for (const id of [orgId, otherOrgId].filter(Boolean)) {
      await owner.schoolOrder.deleteMany({ where: { organizationId: id } });
      await owner.organization.delete({ where: { id } });
    }
    if (userId) await owner.user.delete({ where: { id: userId } });
    await owner.$disconnect();
    await prisma.onModuleDestroy?.();
  });

  it('takes an order with typed-in items and no price', async () => {
    const o = await as(() =>
      orders.submit(schoolId, {
        lines: [{ variantId: listedId, quantity: 10 }],
        typedItems: [
          { description: 'Chalk, white, box of 100', quantity: 5 },
          { description: 'Wall clock', quantity: 2 },
          { description: 'Globe', quantity: 1 },
        ],
      }),
    );
    orderId = o.id;
    expect(o.status).toBe('SUBMITTED');
    expect(o.total).toBe(550);
    expect(o.typedItems.map((t) => [t.description, t.quantity, t.status])).toEqual([
      ['Chalk, white, box of 100', 5, 'PENDING'],
      ['Wall clock', 2, 'PENDING'],
      ['Globe', 1, 'PENDING'],
    ]);
    expect(notifier.notifyStaff.mock.calls.at(-1)[3]).toContain('3 items not on your price list');
  });

  it('accepts an order of typed-in items only, and refuses an empty one', async () => {
    await expect(as(() => orders.submit(schoolId, { lines: [], typedItems: [] }))).rejects.toThrow('Add at least one item');
    const o = await as(() => orders.submit(schoolId, { lines: [], typedItems: [{ description: 'Projector', quantity: 1 }] }));
    expect([o.lines.length, o.typedItems.length]).toEqual([0, 1]);
  });

  it('will not confirm while a typed-in item is unanswered', async () => {
    await expect(as(() => orders.confirm(orderId, {}))).rejects.toThrow('Answer the items the school typed in first');
  });

  it('adds typed-in items as an existing product and as a new one, or marks them unavailable', async () => {
    const [chalk, clock, globe] = (await as(() => orders.get(orderId))).typedItems;
    await as(() => orders.addTypedItem(orderId, chalk.id, { variantId: existingId, unitPrice: 140 }));
    await as(() => orders.addTypedItem(orderId, clock.id, { newProduct: { name: 'Wall clock', price: 900 }, unitPrice: 850 }));
    const o = await as(() => orders.typedItemUnavailable(orderId, globe.id, { note: 'Out of print' }));
    expect(o.typedItems.map((t) => t.status)).toEqual(['ADDED', 'ADDED', 'UNAVAILABLE']);
    expect(o.lines.map((l) => [l.title, l.unitPrice, l.quantityOrdered]).sort()).toEqual([
      ['Chalk box', 140, 5],
      ['Exercise book', 55, 10],
      ['Wall clock', 850, 2],
    ]);
    expect(o.total).toBe(550 + 700 + 1700);
    const made = await owner.productVariant.findFirstOrThrow({ where: { product: { organizationId: orgId, name: 'Wall clock' } } });
    expect([Number(made.price), Number(made.schoolPrice), made.onSchoolList, made.sku]).toEqual([900, 850, true, expect.stringMatching(/^REQ-/)]);
    expect(Number((await owner.productVariant.findUniqueOrThrow({ where: { id: existingId } })).price)).toBe(150);
    await expect(as(() => orders.addTypedItem(orderId, chalk.id, { variantId: existingId, unitPrice: 1 }))).rejects.toThrow('already answered');
  });

  it('undo takes the line off again', async () => {
    const globe = (await as(() => orders.get(orderId))).typedItems[2];
    const undone = await as(() => orders.undoTypedItem(orderId, globe.id));
    expect(undone.typedItems[2].status).toBe('PENDING');
    const chalk = undone.typedItems[0];
    const o = await as(() => orders.undoTypedItem(orderId, chalk.id));
    expect(o.lines.map((l) => l.title)).not.toContain('Chalk box');
    await as(() => orders.addTypedItem(orderId, chalk.id, { variantId: existingId, unitPrice: 140 }));
    await as(() => orders.typedItemUnavailable(orderId, globe.id, {}));
  });

  it('confirming waits for the school, and nothing can be delivered yet', async () => {
    const o = await as(() => orders.confirm(orderId, {}));
    expect([o.status, o.confirmedAt]).toEqual(['AWAITING_SCHOOL', null]);
    expect(notifier.notify.mock.calls.at(-1)[2]).toContain('please accept the prices');
    await expect(as(() => orders.deliver(orderId, { branchId: randomUUID(), receivedByName: 'x' } as never))).rejects.toThrow('Only a confirmed order');
  });

  it('the school accepts within its budget: fewer books, no clock, never more than the supplier confirmed', async () => {
    const o = await as(() => orders.get(orderId));
    const book = o.lines.find((l) => l.title === 'Exercise book')!;
    const clock = o.lines.find((l) => l.title === 'Wall clock')!;
    await expect(as(() => orders.acceptPrices(schoolId, orderId, { name: 'Bursar', lines: [{ lineId: book.id, quantity: 11 }] }))).rejects.toThrow('at most 10');
    await expect(
      as(() => orders.acceptPrices(schoolId, orderId, { name: 'Bursar', lines: o.lines.map((l) => ({ lineId: l.id, quantity: 0 })) })),
    ).rejects.toThrow('Nothing would be left');
    const accepted = await as(() =>
      orders.acceptPrices(schoolId, orderId, { name: 'Jane Bursar', lines: [{ lineId: book.id, quantity: 6 }, { lineId: clock.id, quantity: 0 }] }),
    );
    expect([accepted.status, accepted.schoolAcceptedBy, accepted.total]).toEqual(['CONFIRMED', 'Jane Bursar', 330 + 700]);
    expect(accepted.confirmedAt).not.toBeNull();
    await expect(as(() => orders.acceptPrices(schoolId, orderId, { name: 'Again' }))).rejects.toThrow('not waiting for you');
  });

  it('another supplier cannot see the typed-in items', async () => {
    const seen = await tenantContext.run({ organizationId: otherOrgId, orgUserId: 'x', role: 'OWNER' as never }, () =>
      new TenantScopedPrismaService(prisma).run((tx) => tx.schoolOrderRequest.count({ where: { orderId } })),
    );
    expect(seen).toBe(0);
  });
});
