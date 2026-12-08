import { randomUUID } from 'crypto';
import { PrismaClient } from '@prisma/client';
import { AlertsService } from '../src/alerts/alerts.service';
import { AuditLogService } from '../src/common/audit/audit-log.service';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { TenantScopedPrismaService } from '../src/common/prisma/tenant-scoped-prisma.service';
import { tenantContext } from '../src/common/tenant/tenant-context';
import { EtimsOwnTillService } from '../src/etims/etims-own-till.service';
import { recordOnlineSale } from '../src/online-orders/online-order-sale';
import { toOrderView } from '../src/online-orders/online-orders.service';

/** Online orders reported to KRA by the shop's own till system, against a real Postgres with rls.sql applied. */
const hasDb = !!process.env.DATABASE_URL && !!process.env.DIRECT_URL;
const describeIfDb = hasDb ? describe : describe.skip;
jest.setTimeout(30_000);

describeIfDb("Online sales reported by the shop's own till", () => {
  let owner: PrismaClient;
  let prisma: PrismaService;
  let tenant: TenantScopedPrismaService;
  let ownTill: EtimsOwnTillService;
  let alerts: AlertsService;
  const orgIds: string[] = [];
  const userIds: string[] = [];
  let orgId: string;
  let orgUserId: string;
  let otherOrgId: string;
  let otherOrgUserId: string;
  const orderNumbers: string[] = [];

  const as = <T>(fn: () => Promise<T>, org = orgId, user = orgUserId) =>
    tenantContext.run({ organizationId: org, orgUserId: user, role: 'OWNER' as never }, fn);

  async function business(name: string) {
    const id = randomUUID();
    orgIds.push(id);
    await owner.organization.create({ data: { id, name: `${name} ${id}`, industryType: 'RETAIL' } });
    const user = await owner.user.create({ data: { email: `own-till-${randomUUID()}@example.com`, passwordHash: 'x', fullName: `${name} Owner` } });
    userIds.push(user.id);
    const ou = await owner.orgUser.create({ data: { organizationId: id, userId: user.id, role: 'OWNER' } });
    return { id, orgUserId: ou.id };
  }

  async function paidOrder(branchId: string, variantId: string, daysAgo: number) {
    const orderNumber = `ZR-${randomUUID().slice(0, 8).toUpperCase()}`;
    orderNumbers.push(orderNumber);
    const order = await owner.onlineOrder.create({
      data: {
        organizationId: orgId,
        branchId,
        orderNumber,
        status: 'ACCEPTED',
        fulfilmentType: 'PICKUP',
        buyerName: 'Akinyi',
        buyerPhone: '254711000001',
        shopName: 'Duka',
        shopSlug: `duka-${orderNumber}`,
        subtotal: 1160,
        amountDue: 1160,
        commissionRate: 0.02,
        paymentPhone: '254711000001',
        paymentDeadline: new Date(),
        mpesaReceiptNumber: `R${orderNumber}`,
        lines: { create: [{ variantId, productName: 'Unga', variantSku: 'UNGA-2', quantity: 2, unitPrice: 580, lineTotal: 1160 }] },
      },
      include: { lines: true },
    });
    const saleId = await as(() => tenant.run((tx) => recordOnlineSale(tx, order)));
    const at = new Date(Date.now() - daysAgo * 86_400_000);
    await owner.sale.update({ where: { id: saleId }, data: { createdAt: at } });
    await owner.onlineOrder.update({ where: { id: order.id }, data: { saleId } });
    return orderNumber;
  }

  beforeAll(async () => {
    owner = new PrismaClient({ datasources: { db: { url: process.env.DIRECT_URL } } });
    prisma = new PrismaService();
    await prisma.onModuleInit();
    tenant = new TenantScopedPrismaService(prisma);
    ownTill = new EtimsOwnTillService(tenant, new AuditLogService());
    alerts = new AlertsService(tenant);

    ({ id: orgId, orgUserId } = await business('Own till'));
    ({ id: otherOrgId, orgUserId: otherOrgUserId } = await business('Other shop'));
    const branchId = (await owner.branch.create({ data: { organizationId: orgId, name: 'Main' } })).id;
    const taxClassId = (await owner.taxClass.create({ data: { organizationId: orgId, name: 'VAT 16%', rate: 0.16 } })).id;
    const product = await owner.product.create({ data: { organizationId: orgId, name: 'Unga', taxClassId } });
    const variantId = (await owner.productVariant.create({ data: { productId: product.id, sku: `UNGA-${orgId}`, price: 580 } })).id;
    await owner.etimsSetting.create({ data: { organizationId: orgId, ownTillOnline: true, ownTillStartAt: new Date(Date.now() - 5 * 86_400_000) } });
    await paidOrder(branchId, variantId, 2);
    await paidOrder(branchId, variantId, 0);
  });

  afterAll(async () => {
    for (const id of orgIds) {
      await owner.auditLog.deleteMany({ where: { organizationId: id } });
      await owner.onlineOrderLine.deleteMany({ where: { order: { organizationId: id } } });
      await owner.onlineOrder.deleteMany({ where: { organizationId: id } });
      await owner.salePayment.deleteMany({ where: { sale: { organizationId: id } } });
      await owner.saleLineItem.deleteMany({ where: { sale: { organizationId: id } } });
      await owner.sale.deleteMany({ where: { organizationId: id } });
      await owner.cashierSession.deleteMany({ where: { terminal: { branch: { organizationId: id } } } });
      await owner.terminal.deleteMany({ where: { branch: { organizationId: id } } });
      await owner.productVariant.deleteMany({ where: { product: { organizationId: id } } });
      await owner.product.deleteMany({ where: { organizationId: id } });
      await owner.organization.delete({ where: { id } });
    }
    if (userIds.length) await owner.user.deleteMany({ where: { id: { in: userIds } } });
    await owner.$disconnect();
    await prisma.onModuleDestroy?.();
  });

  it('lists both orders as waiting, with the VAT inside each price', async () => {
    const r = await as(() => ownTill.list());
    expect(r.waiting).toBe(2);
    expect(r.orders.map((o) => o.orderNumber)).toEqual(orderNumbers);
    expect(r.orders[0]).toMatchObject({ total: 1160, tax: 160, lines: [{ name: 'Unga', quantity: 2, unitPrice: 580, letter: 'B' }] });
  });

  it("warns the owner about yesterday's unreported order, not today's", async () => {
    const { items } = await as(() => alerts.staff());
    expect(items.filter((i) => i.kind === 'KRA').map((i) => i.title)).toEqual(['1 online order not yet reported to KRA']);
  });

  it('another business cannot see or record these orders', async () => {
    const r = await as(() => ownTill.record({ entries: [{ orderNumber: orderNumbers[0], kraInvoiceNo: 'X1' }] }), otherOrgId, otherOrgUserId);
    expect(r).toMatchObject({ saved: 0, problems: [{ reason: expect.stringMatching(/No online order/) }] });
    expect((await as(() => ownTill.list('2030-01-01'), otherOrgId, otherOrgUserId)).orders).toEqual([]);
  });

  it('records the KRA number: the order drops off the list and the warning, and the customer sees it', async () => {
    const r = await as(() => ownTill.record({ entries: [{ orderNumber: orderNumbers[0], kraInvoiceNo: '0012345' }] }));
    expect(r).toEqual({ saved: 1, unchanged: 0, problems: [] });
    expect((await as(() => ownTill.list())).orders.map((o) => o.orderNumber)).toEqual([orderNumbers[1]]);
    expect((await as(() => alerts.staff())).items.some((i) => i.kind === 'KRA')).toBe(false);
    const order = await owner.onlineOrder.findUniqueOrThrow({ where: { orderNumber: orderNumbers[0] }, include: { lines: true } });
    expect(toOrderView(order).kraInvoiceNo).toBe('0012345');
    expect(order.kraInvoiceBy).toBe('Own till Owner');
    expect(await owner.auditLog.count({ where: { organizationId: orgId, action: 'etims.own_till.record' } })).toBe(1);
  });
});
