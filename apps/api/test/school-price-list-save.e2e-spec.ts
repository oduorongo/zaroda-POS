import { randomUUID } from 'crypto';
import { PrismaClient, Role } from '@prisma/client';
import { AuditLogService } from '../src/common/audit/audit-log.service';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { TenantScopedPrismaService } from '../src/common/prisma/tenant-scoped-prisma.service';
import { tenantContext } from '../src/common/tenant/tenant-context';
import { PriceListService } from '../src/school-supplier/price-list.service';

/** "Keep all as school prices" on a big catalogue saves in one go, with each changed counter price audited. */
const hasDb = !!process.env.DATABASE_URL && !!process.env.DIRECT_URL;
const describeIfDb = hasDb ? describe : describe.skip;
jest.setTimeout(60_000);

describeIfDb('School price list: saving a big list', () => {
  let owner: PrismaClient;
  let prisma: PrismaService;
  let service: PriceListService;
  const orgId = randomUUID();
  const otherOrgId = randomUUID();
  let orgUserId = '';
  let userId = '';
  let ids: string[] = [];
  let otherId = '';

  beforeAll(async () => {
    owner = new PrismaClient({
      datasources: { db: { url: process.env.DIRECT_URL } },
    });
    prisma = new PrismaService();
    await prisma.onModuleInit();
    service = new PriceListService(
      new TenantScopedPrismaService(prisma),
      new AuditLogService(),
    );
    for (const id of [orgId, otherOrgId])
      await owner.organization.create({
        data: { id, name: `Prices ${id}`, industryType: 'SCHOOL_SUPPLIER' },
      });
    userId = (
      await owner.user.create({
        data: {
          email: `prices-${randomUUID()}@example.com`,
          passwordHash: 'x',
          fullName: 'Owner',
        },
      })
    ).id;
    orgUserId = (
      await owner.orgUser.create({
        data: { organizationId: orgId, userId, role: 'OWNER' },
      })
    ).id;
    const product = await owner.product.create({
      data: { organizationId: orgId, name: 'Exercise book' },
    });
    await owner.productVariant.createMany({
      data: Array.from({ length: 500 }, (_, i) => ({
        productId: product.id,
        sku: `EXB-${orgId}-${i}`,
        price: 100 + i,
        schoolPrice: i === 1 ? 5 : null,
      })),
    });
    ids = (
      await owner.productVariant.findMany({
        where: { productId: product.id },
        orderBy: { price: 'asc' },
      })
    ).map((v) => v.id);
    const other = await owner.product.create({
      data: { organizationId: otherOrgId, name: 'Not mine' },
    });
    otherId = (
      await owner.productVariant.create({
        data: { productId: other.id, sku: `X-${otherOrgId}`, price: 10 },
      })
    ).id;
  });

  afterAll(async () => {
    await owner.auditLog.deleteMany({ where: { organizationId: orgId } });
    for (const id of [orgId, otherOrgId])
      await owner.organization.delete({ where: { id } });
    await owner.user.delete({ where: { id: userId } });
    await owner.$disconnect();
    await prisma.onModuleDestroy?.();
  });

  const as = <T>(fn: () => Promise<T>) =>
    tenantContext.run(
      { organizationId: orgId, orgUserId, role: Role.OWNER },
      fn,
    );

  it('saves 500 school prices and lowered counter prices in one batch', async () => {
    const before = await owner.productVariant.findMany({
      where: { id: { in: ids } },
    });
    const price = new Map(before.map((v) => [v.id, Number(v.price)]));
    const started = Date.now();
    const r = await as(() =>
      service.save({
        entries: ids.map((id, i) => ({
          variantId: id,
          onSchoolList: true,
          schoolPrice: price.get(id)!,
          price:
            i === 0 ? price.get(id)! : Math.round(price.get(id)! * 90) / 100,
        })),
      }),
    );
    expect(Date.now() - started).toBeLessThan(10_000);
    expect(r).toEqual({ saved: 500, counterPricesChanged: 499 });
    const after = new Map(
      (await owner.productVariant.findMany({ where: { id: { in: ids } } })).map(
        (v) => [v.id, v],
      ),
    );
    const v1 = after.get(ids[1])!;
    expect([v1.onSchoolList, Number(v1.schoolPrice), Number(v1.price)]).toEqual(
      [true, 101, 90.9],
    );
    expect(Number(after.get(ids[0])!.price)).toBe(100);
    expect(
      await owner.auditLog.count({
        where: {
          organizationId: orgId,
          action: 'catalog.counter_price_changed',
        },
      }),
    ).toBe(499);
  });

  it('leaves what a change does not mention, and clears a school price sent as null', async () => {
    await as(() =>
      service.save({
        entries: [
          { variantId: ids[2], schoolPrice: null },
          { variantId: ids[3], onSchoolList: false },
        ],
      }),
    );
    const [a, b] = await Promise.all(
      [ids[2], ids[3]].map((id) =>
        owner.productVariant.findUniqueOrThrow({ where: { id } }),
      ),
    );
    expect([a.onSchoolList, a.schoolPrice, Number(a.price)]).toEqual([
      true,
      null,
      91.8,
    ]);
    expect([b.onSchoolList, Number(b.schoolPrice)]).toEqual([false, 103]);
  });

  it("cannot touch another business's product", async () => {
    await expect(
      as(() =>
        service.save({ entries: [{ variantId: otherId, schoolPrice: 1 }] }),
      ),
    ).rejects.toThrow(/not found/);
  });
});
