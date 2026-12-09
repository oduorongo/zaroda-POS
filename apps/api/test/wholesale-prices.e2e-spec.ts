import { randomUUID } from 'crypto';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { PrismaClient, Role } from '@prisma/client';
import { AuditLogService } from '../src/common/audit/audit-log.service';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { TenantScopedPrismaService } from '../src/common/prisma/tenant-scoped-prisma.service';
import { tenantContext } from '../src/common/tenant/tenant-context';
import { CustomersService } from '../src/customers/customers.service';
import { InventoryTransactionsService } from '../src/inventory/inventory-transactions.service';
import { OnlineOrdersService } from '../src/online-orders/online-orders.service';
import { ShopCatalogService } from '../src/online-orders/shop-catalog.service';
import { RecipesService } from '../src/recipes/recipes.service';
import { SalesService } from '../src/sales/sales.service';

/* eslint-disable @typescript-eslint/no-explicit-any */
/** Wholesale customers pay wholesale prices at the till and, once linked by the shop's private link, online. */
const hasDb = !!process.env.DATABASE_URL && !!process.env.DIRECT_URL;
const describeIfDb = hasDb ? describe : describe.skip;
jest.setTimeout(60_000);

describeIfDb('Wholesale prices', () => {
  let owner: PrismaClient;
  let prisma: PrismaService;
  let customers: CustomersService;
  let sales: SalesService;
  let online: OnlineOrdersService;
  const orgId = randomUUID();
  const slug = `wholesale-${orgId.slice(0, 8)}`;
  const userIds: string[] = [];
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    owner = new PrismaClient({ datasources: { db: { url: process.env.DIRECT_URL } } });
    prisma = new PrismaService();
    await prisma.onModuleInit();
    const tenant = new TenantScopedPrismaService(prisma);
    const events = new EventEmitter2();
    const config = { get: (k: string) => (k === 'STOREFRONT_BASE_URL' ? 'https://shop.example' : undefined) } as any;
    customers = new CustomersService(tenant, new AuditLogService(), config);
    sales = new SalesService(tenant, new InventoryTransactionsService(tenant, events), customers, new RecipesService(tenant), new AuditLogService(), events);
    online = new OnlineOrdersService(prisma, tenant, new ShopCatalogService(prisma, { publicUrl: (k: string) => k } as any), {} as any, {} as any, {} as any, { send: async () => ({}) } as any, config);

    await owner.organization.create({ data: { id: orgId, name: `Wholesale ${orgId}`, industryType: 'SCHOOL_SUPPLIER', isDemo: true } });
    for (const role of ['OWNER', 'CASHIER'] as const) {
      const u = await owner.user.create({ data: { email: `wh-${randomUUID()}@example.com`, passwordHash: 'x', fullName: role } });
      userIds.push(u.id);
      ids[role] = (await owner.orgUser.create({ data: { organizationId: orgId, userId: u.id, role } })).id;
    }
    ids.branch = (await owner.branch.create({ data: { organizationId: orgId, name: 'Main' } })).id;
    ids.terminal = (await owner.terminal.create({ data: { branchId: ids.branch, deviceLabel: 'Till 1' } })).id;
    ids.session = (await owner.cashierSession.create({ data: { terminalId: ids.terminal, orgUserId: ids.CASHIER } })).id;
    const product = await owner.product.create({ data: { organizationId: orgId, name: 'Exercise book', onlineVisible: true } });
    ids.book = (await owner.productVariant.create({ data: { productId: product.id, sku: `EXB-${orgId}`, price: 60, wholesalePrice: 45 } })).id;
    ids.pen = (await owner.productVariant.create({ data: { productId: product.id, sku: `PEN-${orgId}`, name: 'Pen', price: 20 } })).id;
    for (const v of [ids.book, ids.pen]) await owner.inventoryItem.create({ data: { branchId: ids.branch, variantId: v, quantity: 100 } });
    await owner.onlineStore.create({ data: { organizationId: orgId, slug, displayName: 'Wholesale Books', addonActive: true, isPublished: true, fulfilmentBranchId: ids.branch, pickupEnabled: true } });
    ids.shop = (await owner.customer.create({ data: { organizationId: orgId, name: 'Kisumu Bookshop', phone: '254711000222' } })).id;
    ids.buyer = (await owner.buyer.create({ data: { phone: `2547${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}` } })).id;
  });

  afterAll(async () => {
    await owner.onlineOrder.deleteMany({ where: { organizationId: orgId } });
    await owner.organization.delete({ where: { id: orgId } });
    await owner.buyer.delete({ where: { id: ids.buyer } });
    await owner.user.deleteMany({ where: { id: { in: userIds } } });
    await owner.$disconnect();
    await prisma.onModuleDestroy?.();
  });

  const as = <T>(role: 'OWNER' | 'CASHIER', fn: () => Promise<T>) =>
    tenantContext.run({ organizationId: orgId, orgUserId: ids[role], role: role as Role }, fn);
  const sale = (customerId: string | undefined, amount: number) =>
    as('CASHIER', () =>
      sales.create({
        clientId: randomUUID(),
        branchId: ids.branch,
        terminalId: ids.terminal,
        cashierSessionId: ids.session,
        customerId,
        lineItems: [{ variantId: ids.book, quantity: 2 }, { variantId: ids.pen, quantity: 1 }],
        payments: [{ method: 'CASH', amount }],
      } as any),
    );

  it('only an owner or manager can make a customer wholesale', async () => {
    await expect(as('CASHIER', () => customers.update(ids.shop, { isWholesale: true }))).rejects.toThrow(/owner or a manager/);
    await as('OWNER', () => customers.update(ids.shop, { isWholesale: true }));
    expect(await owner.auditLog.count({ where: { organizationId: orgId, action: 'customer.wholesale_changed' } })).toBe(1);
  });

  it('charges wholesale prices at the till for a wholesale customer, counter prices otherwise', async () => {
    await expect(sale(ids.shop, 140)).rejects.toThrow(/does not match sale total 110.00/);
    const r = await sale(ids.shop, 110);
    expect(Number(r.total)).toBe(110);
    expect(Number((await sale(undefined, 140)).total)).toBe(140);
  });

  it('links a shopper by the private link, once, and prices their online order at wholesale', async () => {
    expect(await online.wholesalePrices(ids.buyer, slug)).toEqual({ wholesale: false });
    const { url } = await as('OWNER', () => customers.wholesaleLink(ids.shop));
    expect(url).toMatch(new RegExp(`^https://shop.example/s/${slug}/wholesale\\?k=`));
    const key = new URL(url).searchParams.get('k')!;
    expect(await online.claimWholesale(ids.buyer, slug, key)).toEqual({ shopName: 'Wholesale Books', customerName: 'Kisumu Bookshop' });
    await expect(online.claimWholesale(ids.buyer, slug, key)).rejects.toThrow(/not working/);
    expect(await online.wholesalePrices(ids.buyer, slug)).toEqual({ wholesale: true, customerName: 'Kisumu Bookshop', prices: { [ids.book]: 45 } });
    const order: any = await online.createOrder(ids.buyer, {
      shopSlug: slug,
      fulfilmentType: 'PICKUP',
      paymentPhone: '0711000333',
      lines: [{ variantId: ids.book, quantity: 2 }, { variantId: ids.pen, quantity: 1 }],
    } as any);
    expect(Number(order.subtotal)).toBe(110);
  });

  it('taking wholesale away unlinks the shopper', async () => {
    await as('OWNER', () => customers.update(ids.shop, { isWholesale: false }));
    expect(await online.wholesalePrices(ids.buyer, slug)).toEqual({ wholesale: false });
  });
});
