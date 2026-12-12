import { randomUUID } from 'crypto';
import { JwtService } from '@nestjs/jwt';
import { PrismaClient } from '@prisma/client';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { TenantScopedPrismaService } from '../src/common/prisma/tenant-scoped-prisma.service';
import { AuthService } from '../src/auth/auth.service';
import { SeasonalBillingService } from '../src/seasonal-billing/seasonal-billing.service';
import { assertPlanAllows } from '../src/common/plans/plan-limits';

/** School orders only: a school supplier with no till, billed by term at its own price, and movable to the School Supplier plan. */
const hasDb = !!process.env.DATABASE_URL && !!process.env.DIRECT_URL;
const describeIfDb = hasDb ? describe : describe.skip;
jest.setTimeout(30_000);

describeIfDb('School orders only plan', () => {
  let owner: PrismaClient;
  let prisma: PrismaService;
  let auth: AuthService;
  let seasonal: SeasonalBillingService;
  const orgs: string[] = [];
  const emails: string[] = [];

  const register = (industryType: string) => {
    const email = `school-orders-${randomUUID()}@example.com`;
    emails.push(email);
    return auth.register({
      organizationName: 'Orders Only Supplies',
      industryType,
      planTier: 'SCHOOL_ORDERS',
      ownerFullName: 'Owner',
      ownerEmail: email,
      ownerPassword: 'password123',
      branchName: 'Main',
    } as never);
  };

  const asOwner = <T>(organizationId: string, fn: (tx: never) => Promise<T>) =>
    owner.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.current_tenant', ${organizationId}, true)`;
      return fn(tx as never);
    });

  beforeAll(async () => {
    owner = new PrismaClient({ datasources: { db: { url: process.env.DIRECT_URL } } });
    prisma = new PrismaService();
    await prisma.onModuleInit();
    seasonal = new SeasonalBillingService(prisma, new TenantScopedPrismaService(prisma), {} as never, { get: () => undefined } as never);
    auth = new AuthService(prisma, new JwtService({ secret: 'test' }), {} as never, seasonal);
  });

  afterAll(async () => {
    for (const id of orgs) await owner.organization.delete({ where: { id } }).catch(() => undefined);
    await owner.user.deleteMany({ where: { email: { in: emails } } });
    await owner.$disconnect();
    await prisma.onModuleDestroy?.();
  });

  it('signs a school supplier up with no till, billed by term at KES 8,500 a year', async () => {
    const res = await register('SCHOOL_SUPPLIER');
    orgs.push(res.organizationId);
    expect(res.terminalId).toBeNull();
    const sub = await owner.subscription.findUniqueOrThrow({ where: { organizationId: res.organizationId }, include: { plan: true, instalments: true } });
    expect(sub.plan.tier).toBe('SCHOOL_ORDERS');
    expect(sub.plan.maxDevices).toBe(0);
    const total = sub.instalments.filter((i) => i.term > 0).reduce((t, i) => t + Number(i.amount), 0);
    expect(total).toBeGreaterThan(0);
    expect(total).toBeLessThanOrEqual(8500);
    await expect(asOwner(res.organizationId, (tx) => assertPlanAllows(tx, res.organizationId, 'TERMINAL'))).rejects.toThrow(/School orders only plan has no till/);
  });

  it('is only for school suppliers and uniform makers', async () => {
    await expect(register('RETAIL')).rejects.toThrow(/School orders only plan is for school suppliers/);
  });

  it('moves to the School Supplier plan: unpaid terms take its price and a till is allowed', async () => {
    const organizationId = orgs[0];
    const plan = await owner.plan.findUniqueOrThrow({ where: { tier: 'SEASONAL' } });
    const updated = await seasonal.changePlan(organizationId, plan);
    expect(updated.plan.tier).toBe('SEASONAL');
    const terms = await owner.seasonalTerm.findMany();
    const due = await owner.subscriptionInstalment.findMany({ where: { organizationId, status: 'DUE', term: { gt: 0 } } });
    for (const i of due) {
      const share = Number(terms.find((t) => t.term === i.term)!.shareRate);
      expect(Number(i.amount)).toBe(Math.round(Number(plan.annualPriceKes) * share));
    }
    await expect(asOwner(organizationId, (tx) => assertPlanAllows(tx, organizationId, 'TERMINAL'))).resolves.toBeUndefined();
  });
});
