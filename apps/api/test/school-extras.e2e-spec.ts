import { randomUUID } from 'crypto';
import { JwtService } from '@nestjs/jwt';
import { PrismaClient } from '@prisma/client';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { TenantScopedPrismaService } from '../src/common/prisma/tenant-scoped-prisma.service';
import { AuthService } from '../src/auth/auth.service';
import { SeasonalBillingService } from '../src/seasonal-billing/seasonal-billing.service';
import { assertPlanAllows } from '../src/common/plans/plan-limits';

/** A school supplier's extra tills (KES 5,000 a year) and branches (KES 10,000 a year, with a till) go into its term instalments. */
const hasDb = !!process.env.DATABASE_URL && !!process.env.DIRECT_URL;
const describeIfDb = hasDb ? describe : describe.skip;
jest.setTimeout(30_000);

describeIfDb('School supplier extra tills and branches', () => {
  let owner: PrismaClient;
  let prisma: PrismaService;
  let seasonal: SeasonalBillingService;
  let orgId: string;
  const email = `school-extras-${randomUUID()}@example.com`;

  const asOwner = <T>(fn: (tx: never) => Promise<T>) =>
    owner.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.current_tenant', ${orgId}, true)`;
      return fn(tx as never);
    });
  const dueAmounts = () => owner.subscriptionInstalment.findMany({ where: { organizationId: orgId, status: 'DUE', term: { gt: 0 } } });

  beforeAll(async () => {
    owner = new PrismaClient({ datasources: { db: { url: process.env.DIRECT_URL } } });
    prisma = new PrismaService();
    await prisma.onModuleInit();
    seasonal = new SeasonalBillingService(prisma, new TenantScopedPrismaService(prisma), {} as never, { get: () => undefined } as never);
    const auth = new AuthService(prisma, new JwtService({ secret: 'test' }), {} as never, seasonal);
    const res = await auth.register({ organizationName: 'Extras Supplies', industryType: 'SCHOOL_SUPPLIER', ownerFullName: 'Owner', ownerEmail: email, ownerPassword: 'password123', branchName: 'Main' } as never);
    orgId = res.organizationId;
  });

  afterAll(async () => {
    await owner.organization.delete({ where: { id: orgId } }).catch(() => undefined);
    await owner.user.deleteMany({ where: { email } });
    await owner.$disconnect();
    await prisma.onModuleDestroy?.();
  });

  it('refuses a second branch until one is added', async () => {
    await expect(asOwner((tx) => assertPlanAllows(tx, orgId, 'BRANCH'))).rejects.toThrow(/extra branch \(KES 10,000 a year/);
  });

  it('adds an extra till and an extra branch, repricing the unpaid terms', async () => {
    await seasonal.setExtras(orgId, { extraTills: 1 });
    const { subscription } = await seasonal.setExtras(orgId, { extraBranches: 1 });
    expect(subscription.extraTills).toBe(1);
    expect(subscription.extraBranches).toBe(1);
    const annual = Number(subscription.plan.annualPriceKes) + 5000 + 10000;
    const terms = await owner.seasonalTerm.findMany();
    for (const i of await dueAmounts()) {
      expect(Number(i.amount)).toBe(Math.round(annual * Number(terms.find((t) => t.term === i.term)!.shareRate)));
    }
    await expect(asOwner((tx) => assertPlanAllows(tx, orgId, 'BRANCH'))).resolves.toBeUndefined();
  });

  it('allows the plan tills plus the extra till plus the branch till', async () => {
    const branch = await owner.branch.findFirstOrThrow({ where: { organizationId: orgId } });
    const tills = await owner.terminal.count({ where: { branchId: branch.id } });
    for (let n = tills; n < 4; n++) await owner.terminal.create({ data: { branchId: branch.id, deviceLabel: `Till ${n + 1}` } });
    await expect(asOwner((tx) => assertPlanAllows(tx, orgId, 'TERMINAL'))).rejects.toThrow(/allows 4 tills/);
  });

  it('will not remove an extra branch that is in use', async () => {
    await owner.branch.create({ data: { organizationId: orgId, name: 'Second' } });
    await expect(seasonal.setExtras(orgId, { extraBranches: 0 })).rejects.toThrow(/2 branches set up/);
  });
});
