import { randomUUID } from 'crypto';
import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaClient } from '@prisma/client';
import { lastValueFrom, of } from 'rxjs';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { TenantScopedPrismaService } from '../src/common/prisma/tenant-scoped-prisma.service';
import { tenantContext } from '../src/common/tenant/tenant-context';
import { PaidPlanInterceptor } from '../src/common/plans/paid-plan';
import { SuppliersController } from '../src/purchasing/suppliers.controller';
import { CustomersController } from '../src/customers/customers.controller';

/** The free Online Shop only plan is refused paid features on the server; a paid plan and the shop's own features are not. */
const hasDb = !!process.env.DATABASE_URL && !!process.env.DIRECT_URL;
const describeIfDb = hasDb ? describe : describe.skip;
jest.setTimeout(30_000);

const ctxFor = (cls: { prototype: object }, method: string) =>
  ({ getHandler: () => (cls.prototype as Record<string, unknown>)[method], getClass: () => cls, getType: () => 'http' }) as unknown as ExecutionContext;

describeIfDb('Online Shop only plan limits', () => {
  let owner: PrismaClient;
  let prisma: PrismaService;
  let interceptor: PaidPlanInterceptor;
  const orgs: string[] = [];
  let freeOrg: string;
  let paidOrg: string;

  const call = (orgId: string, cls: { prototype: object }, method: string) =>
    tenantContext.run({ organizationId: orgId, orgUserId: randomUUID(), role: 'OWNER' as never }, () =>
      lastValueFrom(interceptor.intercept(ctxFor(cls, method), { handle: () => of('ok') })),
    );

  beforeAll(async () => {
    owner = new PrismaClient({ datasources: { db: { url: process.env.DIRECT_URL } } });
    prisma = new PrismaService();
    await prisma.onModuleInit();
    interceptor = new PaidPlanInterceptor(new Reflector(), new TenantScopedPrismaService(prisma));
    const plan = async (tier: string) =>
      (await owner.plan.findUnique({ where: { tier } })) ??
      owner.plan.create({ data: { tier, name: tier, priceKes: tier === 'ONLINE_ONLY' ? 0 : 1000, maxDevices: tier === 'ONLINE_ONLY' ? 0 : 1, maxBranches: 1 } });
    for (const tier of ['ONLINE_ONLY', 'BASIC']) {
      const id = randomUUID();
      orgs.push(id);
      await owner.organization.create({ data: { id, name: `Limits ${tier} ${id}`, industryType: 'RETAIL' } });
      await owner.subscription.create({ data: { organizationId: id, planId: (await plan(tier)).id, currentPeriodEnd: new Date(Date.now() + 86_400_000) } });
    }
    [freeOrg, paidOrg] = orgs;
  });

  afterAll(async () => {
    for (const id of orgs) await owner.organization.delete({ where: { id } });
    await owner.$disconnect();
    await prisma.onModuleDestroy?.();
  });

  it('refuses a paid feature to a free online shop, with the upgrade code', async () => {
    await expect(call(freeOrg, SuppliersController, 'findAll')).rejects.toMatchObject({ response: { code: 'PLAN_UPGRADE', feature: 'Suppliers' } });
  });

  it('lets a paid plan use it', async () => {
    await expect(call(paidOrg, SuppliersController, 'findAll')).resolves.toBe('ok');
  });

  it('leaves what the free plan includes alone', async () => {
    await expect(call(freeOrg, CustomersController, 'findAll')).resolves.toBe('ok');
  });
});
