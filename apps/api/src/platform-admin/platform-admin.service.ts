import { SYSTEM_TERMINALS } from '../common/plans/plan-limits';
import { randomUUID } from 'crypto';
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { SeasonalBillingService } from '../seasonal-billing/seasonal-billing.service';
import { OnlineStore, Prisma, Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../common/prisma/prisma.service';
import { CreatePlanDto, UpdatePlanDto } from './dto/create-plan.dto';
import { OnboardTenantDto } from './dto/onboard-tenant.dto';
import { RecordPaymentDto } from './dto/record-payment.dto';
import { SetOnlineStoreAddonDto, UpdateOrganizationDto } from './dto/update-organization.dto';
import { DEFAULT_COMMISSION_RATE } from '../online-store/online-store.constants';
import { effectiveStatus, FREE_PLAN_UNTIL, isFreePlan, needsDeviceSubscription, ONLINE_ONLY_TIER, SCHOOL_ORDERS_TIER, SCHOOL_PLAN_TYPES, monthlyPrice, priceProblem, tillPrice, billFor, periodAfterBill, monthlyEquivalent, extraTillPrice, choiceProblem, type BillingChoice } from './subscriptions.util';
import { endOfKenyaDay, trialAppFor, trialEndProblem } from './trial.util';
import { defaultCategoryFor } from '../online-store/shop-categories';

const SALT_ROUNDS = 10;

/**
 * Every method here queries across tenants - the one identity in this
 * system allowed to. Deliberately does NOT use TenantScopedPrismaService
 * (there's no single tenant to scope to) or a BYPASSRLS Postgres role
 * (a heavier piece of infrastructure this pilot doesn't need yet). Instead:
 *
 * - Listing organizations themselves relies on organizations' own
 *   pre-auth RLS exception (prisma/rls.sql: "OR NULLIF(current_setting(...),
 *   '') IS NULL" - the same exception login() already depends on to find
 *   which org an email belongs to before a tenant exists). A plain query
 *   with no set_config call ever made in the transaction sees every row.
 * - Anything scoped to one specific tenant's own child tables (branches,
 *   org users) is fetched by briefly setting app.current_tenant to that
 *   org's id for one transaction, then querying normally within it - the
 *   exact same mechanism TenantScopedPrismaService.run() uses, just
 *   looped across N tenants here instead of fixed to one.
 * - plans carries no RLS; subscriptions/subscription_payments have a
 *   policy whose "no tenant set" arm allows reads and writes (see rls.sql's
 *   "platform billing tables" comment) - so billing is queried directly,
 *   no set_config needed.
 *
 * Documented pilot-scale limit: the loop is N *sequential* round trips
 * for an org-list-with-counts view (deliberately not fired concurrently
 * via Promise.all - this codebase's own load-testing history, see the
 * README, found that firing many concurrent interactive transactions
 * against Neon exhausts the connection pool and produces exactly the
 * P2028 "unable to start a transaction in the given time" this method
 * would otherwise be an easy way to trigger on every page load), not one
 * aggregate query. Fine at this pilot's scale (DESIGN.md's stated
 * target); revisit with a real BYPASSRLS-based read replica or admin
 * role if the platform ever hosts enough tenants for this to matter.
 *
 * Every raw $transaction below passes the same {timeout: 15_000, maxWait:
 * 15_000} override TenantScopedPrismaService.run() and AuthService's own
 * raw transactions use - Prisma's defaults (5s/2s) are already known too
 * short for this project's observed Neon latency (see README's load-test
 * history); omitting the override here isn't a smaller version of that
 * problem, it's the identical bug freshly reintroduced.
 */
const TX_OPTIONS = { timeout: 15_000, maxWait: 15_000 };

/** Platform admin's view of a tenant's shop - status and commission, never the tenant's TUMA credential. */
function toPlatformOnlineStoreView(store: OnlineStore | null) {
  const commissionRate = store?.commissionRate != null ? Number(store.commissionRate) : null;
  return {
    addonActive: store?.addonActive ?? false,
    commissionRate,
    effectiveCommissionRate: commissionRate ?? DEFAULT_COMMISSION_RATE,
    isPublished: store?.isPublished ?? false,
    slug: store?.slug ?? null,
    displayName: store?.displayName ?? null,
    tumaConnected: Boolean(store?.tumaApiKeyEncrypted),
    paymentGateway: store?.paymentGateway ?? 'TUMA',
    mpesaConnected: Boolean(store?.mpesaConsumerKeyEncrypted && store?.mpesaPasskeyEncrypted),
  };
}

@Injectable()
export class PlatformAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly seasonal: SeasonalBillingService,
  ) {}

  async listOrganizations() {
    // Training businesses are listed on their sales team's page instead (8 per team would crowd the real ones).
    const organizations = await this.prisma.organization.findMany({
      where: { isDemo: false },
      orderBy: { createdAt: 'desc' },
    });
    const subscriptions = await this.prisma.subscription.findMany({
      include: { plan: true },
    });
    const subByOrg = new Map(subscriptions.map((s) => [s.organizationId, s]));

    const results = [];
    for (const org of organizations) {
      const counts = await this.countsForOrg(org.id);
      const sub = subByOrg.get(org.id);
      results.push({
        ...org,
        ...counts,
        subscription: sub
          ? {
              planTier: sub.plan.tier,
              planName: sub.plan.name,
              monthlyPriceKes: monthlyPrice(sub), billingChoice: sub.billingChoice, bill: billFor(sub),
              currentPeriodEnd: sub.currentPeriodEnd,
              status: effectiveStatus(sub),
            }
          : null,
      });
    }
    return results;
  }

  async getOrganization(id: string) {
    const org = await this.prisma.organization.findUnique({ where: { id } });
    if (!org) throw new NotFoundException('Organization not found');

    const counts = await this.countsForOrg(id);
    const branches = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.current_tenant', ${id}, true)`;
      return tx.branch.findMany({ orderBy: { name: 'asc' } });
    }, TX_OPTIONS);
    const orgUsers = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.current_tenant', ${id}, true)`;
      return tx.orgUser.findMany({
        select: {
          id: true,
          role: true,
          isActive: true,
          user: { select: { fullName: true, email: true } },
        },
        orderBy: { user: { fullName: 'asc' } },
      });
    }, TX_OPTIONS);
    const subscription = await this.prisma.subscription.findUnique({
      where: { organizationId: id },
      include: { plan: true, payments: { orderBy: { paidAt: 'desc' }, take: 20 } },
    });
    const onlineStore = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.current_tenant', ${id}, true)`;
      return tx.onlineStore.findUnique({ where: { organizationId: id } });
    }, TX_OPTIONS);

    const trial = await this.trialOf(id, org.industryType);

    return {
      ...org,
      ...counts,
      trial,
      branches,
      orgUsers,
      onlineStore: toPlatformOnlineStoreView(onlineStore),
      subscription: subscription
        ? { ...subscription, monthlyPriceKes: monthlyPrice(subscription), tillPriceKes: tillPrice(subscription), extraTillPriceKes: extraTillPrice(subscription), bill: billFor(subscription), status: effectiveStatus(subscription) }
        : null,
    };
  }

  private async countsForOrg(organizationId: string) {
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.current_tenant', ${organizationId}, true)`;
      const branchCount = await tx.branch.count();
      const orgUserCount = await tx.orgUser.count();
      const saleCount = await tx.sale.count();
      const terminalCount = await tx.terminal.count({
        where: { branch: { organizationId } },
      });
      // The org's first branch's location, shown as a "where is this
      // tenant" column on the tenant list - most tenants only ever have
      // one branch at onboarding time, and the earliest one is as good a
      // proxy as any for "where this shop is" when there are several.
      const primaryBranch = await tx.branch.findFirst({
        orderBy: { createdAt: 'asc' },
        select: { county: true, subCounty: true },
      });
      return {
        branchCount,
        orgUserCount,
        saleCount,
        terminalCount,
        county: primaryBranch?.county ?? null,
        subCounty: primaryBranch?.subCounty ?? null,
      };
    }, TX_OPTIONS);
  }

  // ── Plans ────────────────────────────────────────────────────────────

  listPlans() {
    return this.prisma.plan.findMany({ orderBy: { priceKes: 'asc' } });
  }

  async createPlan(dto: CreatePlanDto) {
    if (dto.billingCycle === 'SEASONAL' && !dto.annualPriceKes) throw new BadRequestException('A seasonal plan needs its annual price');
    if (dto.minPriceKes != null && dto.minPriceKes > dto.priceKes) throw new BadRequestException('The lowest price must not be above the full price');
    try {
      return await this.prisma.plan.create({ data: dto });
    } catch (e) {
      // tier is unique - say so, instead of a bare 500 (found when rehearsing
      // the launch against a copy of the live data, where BASIC already exists).
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new ConflictException(`A plan with the tier "${dto.tier}" already exists`);
      }
      throw e;
    }
  }

  async updatePlan(id: string, dto: UpdatePlanDto) {
    const plan = await this.prisma.plan.findUnique({ where: { id } });
    if (!plan) throw new NotFoundException('Plan not found');
    const max = dto.priceKes ?? Number(plan.priceKes);
    const min = dto.minPriceKes !== undefined ? dto.minPriceKes : plan.minPriceKes == null ? null : Number(plan.minPriceKes);
    if (min != null && min > max) throw new BadRequestException('The lowest price must not be above the full price');
    return this.prisma.plan.update({ where: { id }, data: dto });
  }

  // ── Onboarding ───────────────────────────────────────────────────────

  /**
   * Admin-driven onboarding - unlike the public /auth/register (which
   * always starts a BASIC trial), a platform admin picks the plan
   * directly and the tenant starts ACTIVE (isTrial: false), since an
   * admin walking someone through onboarding implies a plan has already
   * been agreed, not a self-serve trial.
   */
  /**
   * options.attribution credits the business to a marketing team and the member who onboarded it (set once, here;
   * only the platform owner can change it later). options.trial starts it on a 14-day free trial, as a self-signup
   * does, instead of straight onto a paid period - which is what team members' onboarding uses.
   */
  async onboardTenant(
    dto: OnboardTenantDto,
    options: { attribution?: { salesTeamId: string; salesAgentId: string }; trial?: boolean } = {},
  ) {
    const plan = await this.prisma.plan.findUnique({ where: { tier: dto.planTier } });
    if (!plan || !plan.active) throw new NotFoundException(`No plan on sale with tier ${dto.planTier}`);
    if (plan.tier === SCHOOL_ORDERS_TIER && !SCHOOL_PLAN_TYPES.includes(dto.industryType)) {
      throw new BadRequestException('The School orders only plan is for school suppliers and uniform makers.');
    }
    const choiceIssue = dto.billingChoice ? choiceProblem(plan, dto.billingChoice) : null;
    if (choiceIssue && plan.billingCycle !== 'SEASONAL') throw new BadRequestException(choiceIssue);
    // Yearly by default, where the plan has a yearly price.
    const billingChoice = dto.billingChoice && !choiceIssue ? dto.billingChoice : choiceProblem(plan, 'ANNUAL') ? 'MONTHLY' : 'ANNUAL';
    const problem = dto.monthlyPriceKes == null ? null : priceProblem(plan, dto.monthlyPriceKes);
    if (problem) throw new BadRequestException(problem);
    const extraTills = dto.extraTills ?? 0;
    if (extraTills > plan.maxExtraTills) {
      throw new BadRequestException(plan.maxExtraTills === 0 ? `The ${plan.name} plan has no extra tills` : `The ${plan.name} plan allows at most ${plan.maxExtraTills} extra till${plan.maxExtraTills === 1 ? '' : 's'}`);
    }
    if (plan.maxDevices > 0 && (dto.terminalCount ?? 1) > plan.maxDevices + extraTills) {
      throw new BadRequestException(`The ${plan.name} plan with ${extraTills} extra till${extraTills === 1 ? '' : 's'} allows ${plan.maxDevices + extraTills} till${plan.maxDevices + extraTills === 1 ? '' : 's'}`);
    }

    const organizationId = randomUUID();
    try {
      return await this.prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT set_config('app.current_tenant', ${organizationId}, true)`;

        await tx.organization.create({
          data: {
            id: organizationId,
            name: dto.organizationName,
            industryType: dto.industryType,
            businessCategory: dto.businessCategory ?? defaultCategoryFor(dto.industryType),
            kraPin: dto.kraPin,
            ...(options.attribution ? { ...options.attribution, salesAssignedAt: new Date() } : {}),
          },
        });

        const user = await tx.user.create({
          data: {
            email: dto.ownerEmail,
            fullName: dto.ownerFullName,
            passwordHash: await bcrypt.hash(dto.ownerPassword, SALT_ROUNDS),
          },
        });

        await tx.orgUser.create({
          data: { organizationId, userId: user.id, role: Role.OWNER },
        });

        const branch = await tx.branch.create({
          data: { organizationId, name: dto.branchName, county: dto.county, subCounty: dto.subCounty },
        });

        const free = needsDeviceSubscription(dto.industryType) && isFreePlan(plan);
        const terminalCount = plan.maxDevices === 0 ? 0 : dto.terminalCount ?? 1;
        for (let i = 1; i <= terminalCount; i++) {
          await tx.terminal.create({
            data: { branchId: branch.id, deviceLabel: `Register ${i}` },
          });
        }

        // No device subscription for a rental landlord - their plan is the rental plan (see needsDeviceSubscription).
        // A seasonal plan (school suppliers) starts with the rest of this school year's term instalments instead of a period.
        const subscription = !needsDeviceSubscription(dto.industryType)
          ? null
          : plan.billingCycle === 'SEASONAL'
            ? await this.seasonal.startSubscription(tx, organizationId, plan)
            : await tx.subscription.create({
              data: {
                organizationId,
                planId: plan.id,
                agreedPriceKes: dto.monthlyPriceKes ?? null,
                extraTills,
                billingChoice,
                // Not a trial: the first bill (a month, a year, or one instalment) is taken as agreed.
                currentPeriodEnd: free
                  ? FREE_PLAN_UNTIL
                  : options.trial
                    ? new Date(Date.now() + 14 * 86_400_000)
                    : periodAfterBill(new Date(), billFor({ plan, extraTills, agreedPriceKes: dto.monthlyPriceKes ?? null, billingChoice })),
                isTrial: free ? false : options.trial ?? false,
              },
            });
        if (subscription && plan.tier === ONLINE_ONLY_TIER) {
          await tx.onlineStore.create({ data: { organizationId, addonActive: true } });
        }

        return { organizationId, branchId: branch.id, subscriptionId: subscription?.id ?? null };
      }, TX_OPTIONS);
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new ConflictException('An account already exists for this email');
      }
      throw e;
    }
  }

  // ── Billing ──────────────────────────────────────────────────────────

  /**
   * Recording a payment extends currentPeriodEnd by the plan's billing
   * period from whichever is later - "now" or the current period end -
   * so paying early stacks onto the existing paid-through date rather
   * than shortening it, and paying late (after the grace window) starts
   * the new period from today rather than backdating.
   */
  async recordPayment(
    organizationId: string,
    dto: RecordPaymentDto,
    platformAdminId: string,
  ) {
    const subscription = await this.prisma.subscription.findUnique({
      where: { organizationId },
      include: { plan: true },
    });
    if (!subscription) throw new NotFoundException('This tenant has no subscription');
    if (subscription.plan.billingCycle === 'SEASONAL') throw new BadRequestException('This business is on a seasonal plan: record the payment against its instalment (Seasonal billing)');
    if (isFreePlan(subscription.plan)) throw new BadRequestException(`This business is on the free ${subscription.plan.name} plan: there is nothing to pay`);

    // One bill for the way the business pays: a month, a year, or one instalment of the year.
    const newPeriodEnd = periodAfterBill(subscription.currentPeriodEnd, billFor(subscription));

    return this.prisma.$transaction(async (tx) => {
      const payment = await tx.subscriptionPayment.create({
        data: {
          subscriptionId: subscription.id,
          amount: dto.amount,
          method: dto.method,
          reference: dto.reference,
          periodEnd: newPeriodEnd,
          recordedByPlatformAdminId: platformAdminId,
        },
      });
      const updated = await tx.subscription.update({
        where: { id: subscription.id },
        data: { currentPeriodEnd: newPeriodEnd, isTrial: false },
        include: { plan: true },
      });
      return { payment, subscription: { ...updated, status: effectiveStatus(updated) } };
    }, TX_OPTIONS);
  }

  // ── Organization edit / deactivate ──────────────────────────────────

  /**
   * organizations carries RLS (see rls.sql) whose WITH CHECK on
   * UPDATE requires app.current_tenant to already equal the row's own
   * id - unlike the pre-auth SELECT exception listOrganizations()/
   * getOrganization() ride, a write always needs the tenant context
   * explicitly set first, same as countsForOrg()/onboardTenant() above.
   */
  async updateOrganization(id: string, dto: UpdateOrganizationDto) {
    const org = await this.prisma.organization.findUnique({ where: { id } });
    if (!org) throw new NotFoundException('Organization not found');

    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.current_tenant', ${id}, true)`;
      return tx.organization.update({ where: { id }, data: dto });
    }, TX_OPTIONS);
  }

  /**
   * "Delete tenant" in this system is always this soft-delete, never a
   * real DELETE - every child table cascades on Organization deletion
   * (branches, sales, staff, audit history, all of it), so a hard
   * delete would be an irreversible, silent data-destruction path this
   * codebase doesn't otherwise have. Deactivating blocks both login
   * paths (AuthService.login/pinLogin check organization.isActive) while
   * preserving every row the tenant ever wrote.
   */
  async setOrganizationActive(id: string, isActive: boolean) {
    const org = await this.prisma.organization.findUnique({ where: { id } });
    if (!org) throw new NotFoundException('Organization not found');

    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.current_tenant', ${id}, true)`;
      return tx.organization.update({
        where: { id },
        data: { isActive, deactivatedAt: isActive ? null : new Date() },
      });
    }, TX_OPTIONS);
  }

  /**
   * Support/recovery path for a tenant user locked out of their own
   * account (forgotten password, no working email access) - there's no
   * self-service "forgot password" flow yet, so this is the only way
   * back in. orgUserId (not userId/email) is the identifier, scoped to
   * this specific organization, so a platform admin can't accidentally
   * reset a user's password in the wrong tenant even if that email
   * belongs to more than one org.
   */
  async resetUserPassword(organizationId: string, orgUserId: string, newPassword: string) {
    const passwordHash = await bcrypt.hash(newPassword, SALT_ROUNDS);

    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.current_tenant', ${organizationId}, true)`;
      const orgUser = await tx.orgUser.findUnique({
        where: { id: orgUserId },
        select: { userId: true, organizationId: true, user: { select: { email: true, fullName: true } } },
      });
      if (!orgUser || orgUser.organizationId !== organizationId) {
        throw new NotFoundException('No such staff member in this organization');
      }
      await tx.user.update({ where: { id: orgUser.userId }, data: { passwordHash } });
      return { email: orgUser.user.email, fullName: orgUser.user.fullName };
    }, TX_OPTIONS);
  }

  async setSuspension(organizationId: string, suspended: boolean) {
    const subscription = await this.prisma.subscription.findUnique({ where: { organizationId } });
    if (!subscription) throw new NotFoundException('This tenant has no subscription');
    const updated = await this.prisma.subscription.update({
      where: { organizationId },
      data: { manuallySuspended: suspended },
      include: { plan: true },
    });
    return { ...updated, status: effectiveStatus(updated) };
  }

  /**
   * Moves a business to another device plan. Onto a free plan: nothing ever falls due. From a free plan onto a paid one: a 14-day
   * trial before the first payment. Between paid plans: the paid-up date stays, the next payment is at the new price.
   * Seasonal plans are moved from Seasonal billing. Tills and branches already set up keep working; only adding more is limited.
   */
  /** Sets the monthly price agreed with a business, inside its plan's range. Returns the price before and after for the audit log. */
  async setAgreedPrice(organizationId: string, price: number) {
    const subscription = await this.prisma.subscription.findUnique({ where: { organizationId }, include: { plan: true } });
    if (!subscription) throw new NotFoundException('This business has no device plan');
    if (subscription.plan.billingCycle === 'SEASONAL') throw new BadRequestException('Seasonal plans are priced from Seasonal billing');
    const problem = priceProblem(subscription.plan, price);
    if (problem) throw new BadRequestException(problem);
    const before = tillPrice(subscription);
    const updated = await this.prisma.subscription.update({
      where: { organizationId },
      data: { agreedPriceKes: price === Number(subscription.plan.priceKes) ? null : price },
      include: { plan: true },
    });
    return { before, after: tillPrice(updated), subscription: { ...updated, monthlyPriceKes: monthlyPrice(updated), tillPriceKes: tillPrice(updated), status: effectiveStatus(updated) } };
  }

  /** Adds or removes extra tills (plan.extraTillKes each; an old agreed price keeps paying its till price). Removing it needs the business to be down to its plan's tills first. */
  async setExtraTills(organizationId: string, extraTills: number) {
    const subscription = await this.prisma.subscription.findUnique({ where: { organizationId }, include: { plan: true } });
    if (!subscription) throw new NotFoundException('This business has no device plan');
    if (subscription.plan.billingCycle === 'SEASONAL') return this.setSeasonalExtras(organizationId, { extraTills }).then((r) => ({ before: r.before.extraTills, after: r.subscription.extraTills, subscription: r.subscription }));
    if (extraTills > subscription.plan.maxExtraTills) {
      throw new BadRequestException(subscription.plan.maxExtraTills === 0 ? `The ${subscription.plan.name} plan has no extra tills` : `The ${subscription.plan.name} plan allows at most ${subscription.plan.maxExtraTills} extra till${subscription.plan.maxExtraTills === 1 ? '' : 's'}`);
    }
    if (extraTills < subscription.extraTills) {
      const inUse = await this.prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT set_config('app.current_tenant', ${organizationId}, true)`;
        return tx.terminal.count({ where: { branch: { organizationId }, deviceLabel: { notIn: SYSTEM_TERMINALS } } });
      }, TX_OPTIONS);
      const limit = subscription.plan.maxDevices + extraTills;
      if (inUse > limit) throw new BadRequestException(`This business has ${inUse} tills set up; the plan without the extra till allows ${limit}. Ask the owner to remove a till first.`);
    }
    const before = subscription.extraTills;
    const updated = await this.prisma.subscription.update({ where: { organizationId }, data: { extraTills }, include: { plan: true } });
    return { before, after: updated.extraTills, subscription: { ...updated, monthlyPriceKes: monthlyPrice(updated), tillPriceKes: tillPrice(updated), status: effectiveStatus(updated) } };
  }

  /** Extra branches (each with one till) on a school supplier's plan, added to its term instalments. */
  async setExtraBranches(organizationId: string, extraBranches: number) {
    const subscription = await this.prisma.subscription.findUnique({ where: { organizationId }, include: { plan: true } });
    if (!subscription) throw new NotFoundException('This business has no device plan');
    if (subscription.plan.billingCycle !== 'SEASONAL') throw new BadRequestException(`The ${subscription.plan.name} plan has no extra branches: move it to a plan with more branches`);
    const r = await this.setSeasonalExtras(organizationId, { extraBranches });
    return { before: r.before.extraBranches, after: r.subscription.extraBranches, subscription: r.subscription };
  }

  private async setSeasonalExtras(organizationId: string, change: { extraTills?: number; extraBranches?: number }) {
    const r = await this.seasonal.setExtras(organizationId, change);
    return { before: r.before, subscription: { ...r.subscription, status: effectiveStatus(r.subscription) } };
  }

  /** The trial a business is on, whichever app it uses: the till plan for shops, the Build or Shamba plan. */
  async trialOf(organizationId: string, industryType: string) {
    const app = trialAppFor(industryType);
    const read = (tx: Prisma.TransactionClient) =>
      app === 'BUILD'
        ? tx.conSubscription.findUnique({ where: { organizationId } }).then((s) => s && { onTrial: s.status === 'TRIAL', endsAt: s.currentPeriodEnd })
        : app === 'SHAMBA'
          ? tx.farmSubscription.findUnique({ where: { organizationId } }).then((s) => s && { onTrial: s.status === 'TRIAL', endsAt: s.currentPeriodEnd })
          : app === 'SHOP'
            ? tx.subscription.findUnique({ where: { organizationId } }).then((s) => s && { onTrial: s.isTrial, endsAt: s.currentPeriodEnd })
            : Promise.resolve(null);
    const sub = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.current_tenant', ${organizationId}, true)`;
      return read(tx);
    }, TX_OPTIONS);
    return { app, onTrial: sub?.onTrial ?? false, endsAt: sub?.endsAt ?? null };
  }

  /** Moves the last day of a business's trial (earlier or later), for shops, Build and Shamba alike. Only while it is on a trial. */
  async setTrialEnd(organizationId: string, endsOn: string) {
    const problem = trialEndProblem(endsOn);
    if (problem) throw new BadRequestException(problem);
    const org = await this.prisma.organization.findUnique({ where: { id: organizationId }, select: { industryType: true } });
    if (!org) throw new NotFoundException('Organization not found');
    const app = trialAppFor(org.industryType);
    if (app === 'NONE') throw new BadRequestException('Rentals plans have no trial');
    const before = await this.trialOf(organizationId, org.industryType);
    if (!before.endsAt) throw new NotFoundException('This business has no plan yet');
    if (!before.onTrial) throw new ConflictException('This business is not on a trial - it has paid or is on a free plan');
    const currentPeriodEnd = endOfKenyaDay(endsOn);
    await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.current_tenant', ${organizationId}, true)`;
      if (app === 'BUILD') await tx.conSubscription.update({ where: { organizationId }, data: { currentPeriodEnd } });
      else if (app === 'SHAMBA') await tx.farmSubscription.update({ where: { organizationId }, data: { currentPeriodEnd } });
      else await tx.subscription.update({ where: { organizationId }, data: { currentPeriodEnd } });
    }, TX_OPTIONS);
    return { app, before: before.endsAt, after: currentPeriodEnd };
  }

  /** How a business pays: monthly, yearly, or the year in instalments. Changing it is switching, so an old agreed price gives way to the plan's prices. */
  async setBillingChoice(organizationId: string, choice: BillingChoice) {
    const subscription = await this.prisma.subscription.findUnique({ where: { organizationId }, include: { plan: true } });
    if (!subscription) throw new NotFoundException('This business has no device plan');
    const problem = choiceProblem(subscription.plan, choice);
    if (problem) throw new BadRequestException(problem);
    if (subscription.billingChoice === choice) return { before: choice, after: choice, subscription: { ...subscription, bill: billFor(subscription), status: effectiveStatus(subscription) } };
    const updated = await this.prisma.subscription.update({ where: { organizationId }, data: { billingChoice: choice, agreedPriceKes: null }, include: { plan: true } });
    return { before: subscription.billingChoice, after: choice, subscription: { ...updated, monthlyPriceKes: monthlyPrice(updated), bill: billFor(updated), status: effectiveStatus(updated) } };
  }

  async changePlan(organizationId: string, planTier: string) {
    const [subscription, plan] = await Promise.all([
      this.prisma.subscription.findUnique({ where: { organizationId }, include: { plan: true } }),
      this.prisma.plan.findUnique({ where: { tier: planTier } }),
    ]);
    if (!subscription) throw new NotFoundException('This business has no device plan');
    if (!plan || !plan.active) throw new NotFoundException('No active plan with that tier');
    if (plan.id === subscription.planId) throw new BadRequestException(`This business is already on the ${plan.name} plan`);
    if (plan.billingCycle === 'SEASONAL' && subscription.plan.billingCycle === 'SEASONAL') {
      const updated = await this.seasonal.changePlan(organizationId, plan);
      return { from: subscription.plan.tier, to: plan.tier, subscription: { ...updated, status: effectiveStatus(updated) } };
    }
    if (plan.billingCycle === 'SEASONAL' || subscription.plan.billingCycle === 'SEASONAL') {
      throw new BadRequestException('A school-term plan can only be changed to another school-term plan (School Supplier or School orders only)');
    }
    const toFree = isFreePlan(plan);
    const fromFree = isFreePlan(subscription.plan);
    const data = toFree
      ? { planId: plan.id, currentPeriodEnd: FREE_PLAN_UNTIL, isTrial: false }
      : fromFree
        ? { planId: plan.id, currentPeriodEnd: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000), isTrial: true }
        : { planId: plan.id };
    // An agreed price belongs to the old plan; the new plan starts at its own price until one is agreed again. Extra tills go if the new plan has none.
    const updated = await this.prisma.subscription.update({
      where: { organizationId },
      data: {
        ...data,
        agreedPriceKes: null,
        extraTills: Math.min(subscription.extraTills, plan.maxExtraTills),
        billingChoice: choiceProblem(plan, subscription.billingChoice as BillingChoice) ? 'MONTHLY' : subscription.billingChoice,
      },
      include: { plan: true },
    });
    return { from: subscription.plan.tier, to: plan.tier, subscription: { ...updated, status: effectiveStatus(updated) } };
  }

  /**
   * Switches the paid Online Shop add-on on or off for one tenant - the
   * only way an online_stores row is ever created (a tenant can only
   * update an existing, active one). Switching off keeps every setting so
   * switching back on restores the shop exactly as it was; the storefront
   * hides any shop whose add-on is off regardless of isPublished.
   */
  async setOnlineStoreAddon(organizationId: string, dto: SetOnlineStoreAddonDto) {
    const org = await this.prisma.organization.findUnique({ where: { id: organizationId } });
    if (!org) throw new NotFoundException('Organization not found');

    const store = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.current_tenant', ${organizationId}, true)`;
      return tx.onlineStore.upsert({
        where: { organizationId },
        create: {
          organizationId,
          addonActive: dto.addonActive,
          commissionRate: dto.commissionRate ?? null,
        },
        update: {
          addonActive: dto.addonActive,
          commissionRate: dto.commissionRate,
        },
      });
    }, TX_OPTIONS);
    return toPlatformOnlineStoreView(store);
  }

  // ── Platform analytics ──────────────────────────────────────────────

  async analytics() {
    // Sales team training businesses (isDemo) are left out: they are never billed.
    const real = { isDemo: false };
    const [organizationCount, subscriptions, terminalCount] = await Promise.all([
      this.prisma.organization.count({ where: real }),
      this.prisma.subscription.findMany({ where: { organization: real }, include: { plan: true } }),
      this.prisma.terminal.count({ where: { branch: { organization: real } } }),
    ]);

    const byStatus: Record<string, number> = { TRIAL: 0, ACTIVE: 0, GRACE: 0, SUSPENDED: 0, READ_ONLY: 0 };
    let mrrKes = 0;
    for (const sub of subscriptions) {
      const status = effectiveStatus(sub);
      byStatus[status] = (byStatus[status] ?? 0) + 1;
      // MRR counts paying (non-trial), non-suspended subscriptions only -
      // a trial or a suspended tenant contributes no recurring revenue.
      if (!sub.isTrial && status !== 'SUSPENDED' && status !== 'READ_ONLY') {
        mrrKes += monthlyEquivalent(sub);
      }
    }

    return {
      tenantCount: organizationCount,
      subscriptionsByStatus: byStatus,
      mrrKes: Math.round(mrrKes),
      deviceCount: terminalCount,
    };
  }
}
