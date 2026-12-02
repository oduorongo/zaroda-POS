import { randomInt, randomUUID } from 'node:crypto';
import { Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { PaymentMethod, Prisma, Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../../common/prisma/prisma.service';
import { generateTempPassword } from '../../common/crypto/temp-password';
import { ConSetupService } from '../../construction/common/con-setup.service';
import { FREE_PLAN_UNTIL, needsDeviceSubscription } from '../../platform-admin/subscriptions.util';
import { FarmSetupService } from '../../farm/farm-setup.service';
import { seedFarmLayout, seedFarmSample } from '../../farm/farm-sample-data';
import { CONSTRUCTION_KIT, Kit, kitLabel, FARM_KIT, otherKit, PRODUCTION_RECIPES, RENTAL_KIT, SERVICE_JOBS, TRAINING_KITS, TRAINING_TYPES, UNIFORM_RECIPES, UNIFORM_SETS } from './training-kits';
import { PRACTICE_SCHOOL_LABEL, PRACTICE_SCHOOL_TYPE, practiceSchool, PracticeSchool, resetPracticeSchoolPassword, schoolSignInUrl } from './practice-school';

type Tx = Prisma.TransactionClient;
const DAY = 86_400_000;
const SALE_DAYS = 14;
const TX = { timeout: 120_000, maxWait: 30_000 };
export const TRAINING_EMAIL_DOMAIN = 'training.zarodasolutions.app';

const startOfDay = (offsetDays: number) => {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  return new Date(d.getTime() + offsetDays * DAY);
};
const siteOf = (v: string | undefined) => (v ?? '').trim().replace(/^https?:\/\//, '').replace(/\/+$/, '');
/** Where a training owner signs in: construction, rentals and farms on their own sites once set, everything else in the back office. */
export const signInUrl = (industryType: string) => {
  const own = siteOf({ CONSTRUCTION: process.env.CONSTRUCTION_DOMAIN, RENTAL: process.env.RENTALS_DOMAIN, FARM: process.env.SHAMBA_DOMAIN }[industryType]);
  const site = own || siteOf(process.env.BACKOFFICE_BASE_URL);
  return site ? `https://${site}/login` : null;
};
const schoolView = (s: PracticeSchool): TrainingAccountView => ({
  industryType: PRACTICE_SCHOOL_TYPE,
  signInUrl: schoolSignInUrl(),
  label: PRACTICE_SCHOOL_LABEL,
  businessName: s.name,
  ownerEmail: s.email,
  organizationId: s.schoolId,
  passwordSetAt: new Date(),
  onlineShop: null,
  ...(s.password ? { password: s.password } : {}),
});
const pick = <T>(xs: T[]) => xs[randomInt(xs.length)];
const between = (lo: number, hi: number) => lo + randomInt(hi - lo + 1);

export const trainingEmail = (teamId: string, industryType: string) =>
  `${industryType.toLowerCase().replace(/_/g, '-')}.${teamId.replace(/-/g, '').slice(0, 6)}@${TRAINING_EMAIL_DOMAIN}`;

// Business types with no Online Shop of their own.
const NO_ONLINE_SHOP = ['RENTAL', 'CONSTRUCTION'];

export interface TrainingAccountView {
  industryType: string;
  signInUrl: string | null;
  label: string;
  businessName: string;
  ownerEmail: string;
  organizationId: string;
  passwordSetAt: Date;
  /** Online Shop switched on; null for business types without one (rentals, construction). */
  onlineShop?: boolean | null;
  password?: string;
}

/**
 * Training businesses for a sales team: one per business type, with sample data and a shared owner login. They are marked
 * isDemo, never attributed to the team (so they earn no commission), and their plans never fall due.
 */
@Injectable()
export class TrainingAccountsService {
  private readonly conSetup: ConSetupService;
  private readonly farmSetup: FarmSetupService;

  constructor(private readonly prisma: PrismaService) {
    this.conSetup = new ConSetupService(prisma);
    this.farmSetup = new FarmSetupService(prisma);
  }

  async list(teamId: string): Promise<TrainingAccountView[]> {
    const rows = await this.prisma.salesTeamTrainingAccount.findMany({
      where: { teamId },
      include: { organization: { select: { name: true } } },
    });
    // Whether each practice shop has the Online Shop switched on (null for rentals and construction, which have none).
    const online = new Map<string, boolean>();
    for (const r of rows.filter((x) => !NO_ONLINE_SHOP.includes(x.industryType))) {
      const store = await this.prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT set_config('app.current_tenant', ${r.organizationId}, true)`;
        return tx.onlineStore.findUnique({ where: { organizationId: r.organizationId }, select: { addonActive: true } });
      });
      online.set(r.organizationId, store?.addonActive ?? false);
    }
    return TRAINING_TYPES.flatMap((t) => {
      const r = rows.find((x) => x.industryType === t);
      return r
        ? [{ industryType: t, signInUrl: signInUrl(t), label: kitLabel(t), businessName: r.organization.name, ownerEmail: r.ownerEmail, organizationId: r.organizationId, passwordSetAt: r.passwordSetAt, onlineShop: online.get(r.organizationId) ?? null }]
        : [];
    });
  }

  private readonly filling = new Map<string, Promise<{ accounts: TrainingAccountView[]; failed: string[] }>>();

  /** The list, after first making any practice business the team is missing (a business type added since, like the farm). */
  async listFilled(teamId: string, showNewPasswords: boolean): Promise<TrainingAccountView[]> {
    const have = await this.prisma.salesTeamTrainingAccount.count({ where: { teamId } });
    let accounts: TrainingAccountView[];
    if (have >= TRAINING_TYPES.length) accounts = [...(await this.list(teamId)), ...(await this.schoolRow(teamId))];
    else {
      let run = this.filling.get(teamId);
      if (!run) {
        run = this.ensureForTeam(teamId).finally(() => this.filling.delete(teamId));
        this.filling.set(teamId, run);
      }
      accounts = (await run).accounts;
    }
    return showNewPasswords ? accounts : accounts.map(({ password: _, ...a }) => a);
  }

  private readonly schoolFilling = new Map<string, Promise<TrainingAccountView[]>>();

  /** The team's practice school on Zaroda School, made the first time it is asked for. Empty when Zaroda School cannot be reached. */
  private schoolRow(teamId: string): Promise<TrainingAccountView[]> {
    let run = this.schoolFilling.get(teamId);
    if (!run) {
      run = (async () => {
        try {
          const team = await this.prisma.salesTeam.findUnique({ where: { id: teamId }, select: { id: true, name: true } });
          const school = team ? await practiceSchool(team, true) : null;
          return school ? [schoolView(school)] : [];
        } catch (e) {
          console.error(`Practice school for team ${teamId} failed:`, e);
          return [];
        }
      })().finally(() => this.schoolFilling.delete(teamId));
      this.schoolFilling.set(teamId, run);
    }
    return run;
  }

  /** Creates whichever training businesses the team is missing. New passwords are returned once and never stored readable. */
  async ensureForTeam(teamId: string, platformAdminId?: string): Promise<{ accounts: TrainingAccountView[]; failed: string[] }> {
    const team = await this.prisma.salesTeam.findUnique({ where: { id: teamId }, select: { id: true, name: true } });
    if (!team) throw new NotFoundException('Team not found');
    const have = new Set((await this.prisma.salesTeamTrainingAccount.findMany({ where: { teamId }, select: { industryType: true } })).map((r) => r.industryType));
    const created = new Map<string, string>();
    const failed: string[] = [];
    for (const type of TRAINING_TYPES.filter((t) => !have.has(t))) {
      try {
        created.set(type, await this.createOne(team, type));
      } catch (e) {
        failed.push(type);
        console.error(`Training account ${type} for team ${teamId} failed:`, e);
      }
    }
    if (created.size && platformAdminId) {
      await this.prisma.platformAuditLog.create({ data: { platformAdminId, action: 'sales_team.training_accounts.create', entityType: 'SalesTeam', entityId: teamId } });
    }
    const accounts = (await this.list(teamId)).map((a) => (created.has(a.industryType) ? { ...a, password: created.get(a.industryType) } : a));
    return { accounts: [...accounts, ...(await this.schoolRow(teamId))], failed };
  }

  async resetPassword(teamId: string, industryType: string, actor: { platformAdminId?: string; agentId?: string }) {
    if (industryType === PRACTICE_SCHOOL_TYPE) {
      const school = await resetPracticeSchoolPassword(teamId).catch((e) => {
        throw new ServiceUnavailableException(`Could not reach Zaroda School: ${(e as Error).message}`);
      });
      if (!school?.password) throw new ServiceUnavailableException('Zaroda School is not connected to this server (SCHOOL_API_URL).');
      return { industryType, ownerEmail: school.email, password: school.password };
    }
    const row = await this.prisma.salesTeamTrainingAccount.findUnique({ where: { teamId_industryType: { teamId, industryType } } });
    if (!row) throw new NotFoundException('No training account of that type for this team');
    const password = generateTempPassword();
    const passwordHash = await bcrypt.hash(password, 10);
    await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.current_tenant', ${row.organizationId}, true)`;
      await tx.user.update({ where: { email: row.ownerEmail }, data: { passwordHash } });
      await tx.salesTeamTrainingAccount.update({ where: { id: row.id }, data: { passwordSetAt: new Date() } });
      await tx.auditLog.create({
        data: { organizationId: row.organizationId, action: 'training_account.reset_password', entityType: 'User', entityId: row.ownerEmail, after: { by: actor.platformAdminId ? 'platform_admin' : 'team_leader', actorId: actor.platformAdminId ?? actor.agentId ?? null } },
      });
    });
    return { industryType, ownerEmail: row.ownerEmail, password };
  }

  private async createOne(team: { id: string; name: string }, industryType: string): Promise<string> {
    const kit = TRAINING_KITS.find((k) => k.industryType === industryType);
    const base = kit ?? otherKit(industryType);
    const password = generateTempPassword();
    const passwordHash = await bcrypt.hash(password, 10);
    const ownerEmail = trainingEmail(team.id, industryType);
    const organizationId = randomUUID();

    await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.current_tenant', ${organizationId}, true)`;
      await tx.organization.create({ data: { id: organizationId, name: `${base.businessName} (Training - ${team.name})`, industryType, country: 'KE', isDemo: true } });
      const user = await tx.user.create({ data: { email: ownerEmail, fullName: base.ownerName, passwordHash } });
      const owner = await tx.orgUser.create({ data: { organizationId, userId: user.id, role: Role.OWNER } });
      const branch = await tx.branch.create({ data: { organizationId, name: base.branchName, county: base.county } });
      const terminal = await tx.terminal.create({ data: { branchId: branch.id, deviceLabel: 'Register 1' } });
      if (needsDeviceSubscription(industryType)) {
        const plan = await tx.plan.findUniqueOrThrow({ where: { tier: 'BASIC' } });
        await tx.subscription.create({ data: { organizationId, planId: plan.id, currentPeriodEnd: FREE_PLAN_UNTIL, isTrial: false } });
      }
      await tx.salesTeamTrainingAccount.create({ data: { teamId: team.id, industryType, organizationId, ownerEmail } });
      // The books start before the sample sales, or the accounts would post none of them (they start on the day first opened).
      await tx.ledgerSettings.create({ data: { organizationId, startDate: startOfDay(-SALE_DAYS - 1) } });

      const items = kit ? await this.seedShop(tx, organizationId, branch.id, terminal.id, owner.id, kit) : new Map<string, string>();
      if (industryType === 'UNIFORM_MAKER') await this.seedUniforms(tx, organizationId, branch.id, items);
      if (industryType === 'MANUFACTURING') await this.seedProduction(tx, organizationId, branch.id, owner.id, items);
      if (industryType === 'SERVICE') await this.seedServiceJobs(tx, organizationId, branch.id, terminal.id, owner.id, items);
      if (industryType === 'RESTAURANT') await this.seedRestaurant(tx, organizationId, branch.id);
      if (industryType === 'HOTEL') await this.seedHotel(tx, organizationId, branch.id);
      if (industryType === 'SALON') await tx.salonResource.createMany({ data: ['Chair 1 - Esther', 'Chair 2 - Wanjiku', 'Nail station'].map((name) => ({ organizationId, branchId: branch.id, name })) });
      if (industryType === 'RENTAL') await this.seedRental(tx, organizationId);
      if (industryType === 'CONSTRUCTION') await this.seedConstruction(tx, organizationId, owner.id);
      if (industryType === 'FARM') await this.seedFarm(tx, organizationId, branch.id);
    }, TX);
    return password;
  }

  /** Products with stock, customers, and two weeks of completed sales (cash and M-Pesa) so reports have something to show. */
  private async seedShop(tx: Tx, organizationId: string, branchId: string, terminalId: string, ownerId: string, kit: Kit) {
    const categories = [...new Set(kit.products.map((x) => x.category))];
    const catIds = new Map(categories.map((c) => [c, randomUUID()]));
    await tx.category.createMany({ data: categories.map((name) => ({ id: catIds.get(name)!, organizationId, name })) });

    const items = kit.products.map((x, i) => ({ ...x, productId: randomUUID(), variantId: randomUUID(), sku: `TRN-${String(i + 1).padStart(3, '0')}`, sold: 0 }));
    await tx.product.createMany({ data: items.map((x) => ({ id: x.productId, organizationId, categoryId: catIds.get(x.category), name: x.name, baseUnit: x.unit ?? 'each', isService: !!x.service })) });
    await tx.productVariant.createMany({
      data: items.map((x) => ({
        id: x.variantId,
        productId: x.productId,
        sku: x.sku,
        price: x.price,
        cost: x.cost || null,
        ...(x.quantityMode ? { quantityMode: x.quantityMode } : {}),
        ...(x.schoolPrice ? { onSchoolList: true, schoolPrice: x.schoolPrice } : {}),
      })),
    });
    const sellable = items.filter((x) => !x.notSold);

    const customerIds = kit.customers.map(() => randomUUID());
    await tx.customer.createMany({ data: kit.customers.map((name, i) => ({ id: customerIds[i], organizationId, name })) });

    const sessions: Prisma.CashierSessionCreateManyInput[] = [];
    const sales: Prisma.SaleCreateManyInput[] = [];
    const lines: Prisma.SaleLineItemCreateManyInput[] = [];
    const payments: Prisma.SalePaymentCreateManyInput[] = [];
    const moves: Prisma.InventoryTransactionCreateManyInput[] = [];
    const [lo, hi] = kit.salesPerDay ?? [4, 8];
    for (let d = -SALE_DAYS; d <= -1; d++) {
      const day = startOfDay(d);
      const sessionId = randomUUID();
      sessions.push({ id: sessionId, terminalId, orgUserId: ownerId, pinStartedAt: new Date(day.getTime() + 5 * 3600_000), pinEndedAt: new Date(day.getTime() + 17 * 3600_000) });
      for (let s = between(lo, hi); s > 0; s--) {
        const saleId = randomUUID();
        const at = new Date(day.getTime() + between(5 * 60, 16 * 60) * 60_000);
        let total = 0;
        const chosen = new Set<number>();
        for (let n = between(1, 3); n > 0; n--) chosen.add(randomInt(sellable.length));
        for (const i of chosen) {
          const it = sellable[i];
          const qty = it.price >= 2000 ? 1 : between(1, 3);
          it.sold += qty;
          total += qty * it.price;
          lines.push({ saleId, variantId: it.variantId, quantity: qty, unitPrice: it.price, isService: !!it.service });
          if (!it.service) moves.push({ branchId, variantId: it.variantId, type: 'SALE', quantityDelta: -qty, referenceId: saleId, unitCost: it.cost || null, createdAt: at });
        }
        sales.push({ id: saleId, organizationId, branchId, terminalId, cashierSessionId: sessionId, cashierOrgUserId: ownerId, customerId: randomInt(3) === 0 ? pick(customerIds) : null, clientId: `training-${saleId}`, status: 'COMPLETED', total, createdAt: at });
        payments.push({ saleId, method: randomInt(5) < 3 ? PaymentMethod.MPESA : PaymentMethod.CASH, amount: total, createdAt: at });
      }
    }

    const opening = startOfDay(-SALE_DAYS - 1);
    const stocked = items.filter((it) => !it.service && it.stock + it.sold > 0);
    moves.unshift(...stocked.map((it) => ({ branchId, variantId: it.variantId, type: 'RECEIPT' as const, quantityDelta: it.stock + it.sold, unitCost: it.cost || null, createdAt: opening })));
    await tx.inventoryItem.createMany({ data: stocked.map((it) => ({ branchId, variantId: it.variantId, quantity: it.stock, lowStockThreshold: Math.max(2, Math.round(it.stock / 8)) })) });
    await tx.cashierSession.createMany({ data: sessions });
    await tx.sale.createMany({ data: sales });
    await tx.saleLineItem.createMany({ data: lines });
    await tx.salePayment.createMany({ data: payments });
    await tx.inventoryTransaction.createMany({ data: moves });
    return new Map(items.map((it) => [it.name, it.variantId]));
  }

  /**
   * A uniform maker's workshop: each piece's materials and tailor rate, a set made of pieces, two tailors, one finished job
   * (with a reject) partly paid and one job still with the tailor. Stock moves and costs match what the real screens do.
   */
  private async seedUniforms(tx: Tx, organizationId: string, branchId: string, ids: Map<string, string>) {
    const id = (name: string) => {
      const v = ids.get(name);
      if (!v) throw new Error(`Uniform kit is missing ${name}`);
      return v;
    };
    const kit = TRAINING_KITS.find((k) => k.industryType === 'UNIFORM_MAKER')!;
    const costOf = (name: string) => kit.products.find((x) => x.name === name)?.cost ?? 0;
    for (const [piece, r] of Object.entries(UNIFORM_RECIPES)) {
      await tx.recipeIngredient.createMany({ data: r.uses.map(([m, qty]) => ({ variantId: id(piece), ingredientVariantId: id(m), quantity: qty })) });
      await tx.productVariant.update({ where: { id: id(piece) }, data: { madeAhead: true, tailorRate: r.rate } });
    }
    for (const [set, parts] of Object.entries(UNIFORM_SETS)) {
      await tx.recipeIngredient.createMany({ data: parts.map(([piece, qty]) => ({ variantId: id(set), ingredientVariantId: id(piece), quantity: qty })) });
    }

    // Made-up people get no phone numbers, so no text can ever reach a real one.
    const akinyi = await tx.tailor.create({ data: { organizationId, name: 'Akinyi Odera', notes: 'Shirts, works in the workshop' } });
    const otieno = await tx.tailor.create({ data: { organizationId, name: 'Otieno Ouma', notes: 'Shorts and trousers, works from home' } });
    const year = startOfDay(0).getUTCFullYear();
    const jobs = [
      { tailorId: akinyi.id, piece: 'School shirt (white) - size 12', quantity: 40, givenOn: -10, handIns: [[-7, 30, 0], [-4, 8, 2]] as [number, number, number][], notes: 'For Kisumu Boys Primary' },
      { tailorId: otieno.id, piece: 'School shorts (grey) - size 12', quantity: 30, givenOn: -5, handIns: [[-2, 10, 0]] as [number, number, number][], notes: null },
    ];
    let n = 0;
    for (const j of jobs) {
      n++;
      const r = UNIFORM_RECIPES[j.piece];
      const materials = r.uses.map(([m, qty]) => ({ variantId: id(m), quantity: Math.round(qty * j.quantity * 1000) / 1000, unitCost: costOf(m) }));
      const materialsCost = Math.round(materials.reduce((t, m) => t + m.quantity * m.unitCost, 0) * 100) / 100;
      const unitCost = Math.round((materialsCost / j.quantity + r.rate) * 100) / 100;
      const good = j.handIns.reduce((t, h) => t + h[1], 0);
      const rejected = j.handIns.reduce((t, h) => t + h[2], 0);
      const done = good + rejected >= j.quantity;
      const job = await tx.tailorJob.create({
        data: {
          organizationId,
          jobNumber: `TJ-${year}-${String(n).padStart(4, '0')}`,
          branchId,
          tailorId: j.tailorId,
          variantId: id(j.piece),
          quantity: j.quantity,
          ratePerPiece: r.rate,
          materialsCost,
          quantityGood: good,
          quantityRejected: rejected,
          status: done ? 'DONE' : 'OPEN',
          dueDate: startOfDay(j.givenOn + 10),
          notes: j.notes,
          createdByName: kit.ownerName,
          createdAt: startOfDay(j.givenOn),
          closedAt: done ? startOfDay(j.handIns[j.handIns.length - 1][0]) : null,
          materials: { create: materials.map((m) => ({ organizationId, ...m })) },
        },
      });
      for (const m of materials) {
        await tx.inventoryItem.update({ where: { branchId_variantId: { branchId, variantId: m.variantId } }, data: { quantity: { decrement: m.quantity } } });
        await tx.inventoryTransaction.create({ data: { branchId, variantId: m.variantId, type: 'TAILORING', quantityDelta: -m.quantity, referenceId: job.id, createdAt: startOfDay(j.givenOn) } });
      }
      for (const [day, g, rej] of j.handIns) {
        await tx.tailorHandIn.create({ data: { organizationId, jobId: job.id, goodQty: g, rejectedQty: rej, labourAmount: g * r.rate, unitCost, receivedByName: kit.ownerName, createdAt: startOfDay(day) } });
        await tx.inventoryItem.update({ where: { branchId_variantId: { branchId, variantId: id(j.piece) } }, data: { quantity: { increment: g } } });
        await tx.inventoryTransaction.create({ data: { branchId, variantId: id(j.piece), type: 'TAILORING', quantityDelta: g, referenceId: job.id, createdAt: startOfDay(day) } });
      }
    }
    await tx.$executeRaw`INSERT INTO document_counters ("organizationId", "kind", "year", "last") VALUES (${organizationId}, 'TJ', ${year}, ${n})`;
    await tx.tailorPayment.create({ data: { organizationId, tailorId: akinyi.id, amount: 2000, method: 'MPESA', reference: 'SKD4TRAIN1', paidOn: startOfDay(-3), recordedByName: kit.ownerName } });
  }

  /**
   * A tree nursery: each seedling's recipe (made ahead, so the till sells it from its own stock), one batch raised and finished
   * (its materials out of stock, the seedlings that took in), one being grown and one planned. Stock moves match the real screens.
   */
  private async seedProduction(tx: Tx, organizationId: string, branchId: string, ownerId: string, ids: Map<string, string>) {
    const id = (name: string) => {
      const v = ids.get(name);
      if (!v) throw new Error(`Production kit is missing ${name}`);
      return v;
    };
    for (const [seedling, uses] of Object.entries(PRODUCTION_RECIPES)) {
      await tx.recipeIngredient.createMany({ data: uses.map(([m, qty]) => ({ variantId: id(seedling), ingredientVariantId: id(m), quantity: qty })) });
      await tx.productVariant.update({ where: { id: id(seedling) }, data: { madeAhead: true } });
    }
    const orders = [
      { seedling: 'Grevillea seedling', planned: 300, actual: 280, created: -42, started: -40, completed: -15, notes: 'Sown for the long rains; 20 did not take' },
      { seedling: 'Avocado seedling (Hass, grafted)', planned: 80, actual: null, created: -11, started: -10, completed: null, notes: 'Grafted last week' },
      { seedling: 'Cypress seedling', planned: 200, actual: null, created: -2, started: null, completed: null, notes: 'For Kanga Secondary School' },
    ];
    for (const o of orders) {
      const order = await tx.productionOrder.create({
        data: {
          organizationId,
          branchId,
          variantId: id(o.seedling),
          plannedQuantity: o.planned,
          actualQuantity: o.actual,
          status: o.completed !== null ? 'COMPLETED' : o.started !== null ? 'IN_PROGRESS' : 'DRAFT',
          notes: o.notes,
          createdById: ownerId,
          createdAt: startOfDay(o.created),
          startedAt: o.started !== null ? startOfDay(o.started) : null,
          completedAt: o.completed !== null ? startOfDay(o.completed) : null,
        },
      });
      if (o.completed === null || o.actual === null) continue;
      const at = startOfDay(o.completed);
      for (const [m, qty] of PRODUCTION_RECIPES[o.seedling]) {
        const used = Math.round(qty * o.actual * 1000) / 1000;
        await tx.inventoryItem.update({ where: { branchId_variantId: { branchId, variantId: id(m) } }, data: { quantity: { decrement: used } } });
        await tx.inventoryTransaction.create({ data: { branchId, variantId: id(m), type: 'PRODUCTION', quantityDelta: -used, referenceId: order.id, createdAt: at } });
      }
      await tx.inventoryItem.update({ where: { branchId_variantId: { branchId, variantId: id(o.seedling) } }, data: { quantity: { increment: o.actual } } });
      await tx.inventoryTransaction.create({ data: { branchId, variantId: id(o.seedling), type: 'PRODUCTION', quantityDelta: o.actual, referenceId: order.id, createdAt: at } });
    }
  }

  /**
   * Home repairs: parts sold with the fitting marked Fit later, as the till does it. Two jobs done (the fee is service income),
   * two still to do (the fee waits on the Installations screen). Parts leave stock on the day they are sold.
   */
  private async seedServiceJobs(tx: Tx, organizationId: string, branchId: string, terminalId: string, ownerId: string, ids: Map<string, string>) {
    const kit = TRAINING_KITS.find((k) => k.industryType === 'SERVICE')!;
    const item = (name: string) => {
      const x = kit.products.find((k) => k.name === name);
      const variantId = ids.get(name);
      if (!x || !variantId) throw new Error(`Service kit is missing ${name}`);
      return { ...x, variantId };
    };
    for (const job of SERVICE_JOBS) {
      const day = startOfDay(-job.soldDaysAgo);
      const at = new Date(day.getTime() + 10 * 3600_000);
      const session = await tx.cashierSession.findFirst({ where: { terminalId, pinStartedAt: { gte: day, lt: new Date(day.getTime() + DAY) } }, select: { id: true } });
      if (!session) throw new Error(`No till session ${job.soldDaysAgo} days ago`);
      const customer = await tx.customer.findFirst({ where: { organizationId, name: job.customer }, select: { id: true } });
      const parts = job.lines.map(([name, qty]) => ({ ...item(name), qty }));
      const fit = item(job.fit);
      const total = parts.reduce((t, x) => t + x.qty * x.price, 0) + fit.price;
      const sale = await tx.sale.create({
        data: { organizationId, branchId, terminalId, cashierSessionId: session.id, cashierOrgUserId: ownerId, customerId: customer?.id ?? null, clientId: `training-${randomUUID()}`, status: 'COMPLETED', total, createdAt: at },
      });
      await tx.saleLineItem.createMany({
        data: [
          ...parts.map((x) => ({ saleId: sale.id, variantId: x.variantId, quantity: x.qty, unitPrice: x.price })),
          { saleId: sale.id, variantId: fit.variantId, quantity: 1, unitPrice: fit.price, isService: true, fitLater: true },
        ],
      });
      await tx.salePayment.create({ data: { saleId: sale.id, method: PaymentMethod.MPESA, amount: total, createdAt: at } });
      for (const x of parts) {
        await tx.inventoryItem.update({ where: { branchId_variantId: { branchId, variantId: x.variantId } }, data: { quantity: { decrement: x.qty } } });
        await tx.inventoryTransaction.create({ data: { branchId, variantId: x.variantId, type: 'SALE', quantityDelta: -x.qty, referenceId: sale.id, unitCost: x.cost, createdAt: at } });
      }
      const doneAt = job.doneDaysAgo === null ? null : new Date(startOfDay(-job.doneDaysAgo).getTime() + 15 * 3600_000);
      await tx.installation.create({
        data: { organizationId, branchId, saleId: sale.id, status: doneAt ? 'DONE' : 'PENDING', doneAt, doneById: doneAt ? ownerId : null, note: doneAt ? 'Done, customer happy' : null, createdAt: at },
      });
    }
  }

  private async seedRestaurant(tx: Tx, organizationId: string, branchId: string) {
    await tx.restaurantTable.createMany({
      data: [['Table 1', 4], ['Table 2', 4], ['Table 3', 2], ['Table 4', 6], ['Patio 1', 4], ['Patio 2', 8]].map(([label, seats]) => ({ organizationId, branchId, label: String(label), seats: Number(seats) })),
    });
  }

  private async seedHotel(tx: Tx, organizationId: string, branchId: string) {
    const types = [
      { name: 'Standard Single', price: 2500, guests: 1, rooms: ['101', '102', '103'] },
      { name: 'Deluxe Double', price: 4500, guests: 2, rooms: ['201', '202', '203'] },
      { name: 'Family Suite', price: 8000, guests: 4, rooms: ['301', '302'] },
    ];
    for (const t of types) {
      const type = await tx.hotelRoomType.create({ data: { organizationId, name: t.name, pricePerNight: t.price, maxGuests: t.guests, quantity: t.rooms.length, description: `${t.name} with en-suite bathroom and free Wi-Fi` } });
      await tx.hotelRoom.createMany({ data: t.rooms.map((number) => ({ organizationId, branchId, roomTypeId: type.id, number, floor: number[0] })) });
    }
  }

  private async seedRental(tx: Tx, organizationId: string) {
    // No phone numbers on made-up people: a reminder or receipt text must never reach a real number.
    const tenants = RENTAL_KIT.tenants.map((name) => ({ id: randomUUID(), organizationId, name }));
    await tx.rentalTenant.createMany({ data: tenants });
    let t = 0;
    for (const prop of RENTAL_KIT.properties) {
      const property = await tx.rentalProperty.create({ data: { organizationId, name: prop.name, address: prop.address } });
      for (const [label, rent] of prop.units) {
        const tenant = tenants[t];
        const unit = await tx.rentalUnit.create({ data: { organizationId, propertyId: property.id, label, monthlyRent: rent, depositAmount: rent, status: tenant ? 'OCCUPIED' : 'VACANT' } });
        if (tenant) {
          await tx.rentalLease.create({ data: { organizationId, unitId: unit.id, tenantId: tenant.id, startDate: startOfDay(-30 * between(2, 10)), monthlyRent: rent, depositAmount: rent, dueDay: 5 } });
          t++;
        }
      }
    }
  }

  /** The demo farm's layout and sample data on the Commercial plan (so trainees can add more), with no phone numbers anywhere. */
  private async seedFarm(tx: Tx, organizationId: string, branchId: string) {
    await this.farmSetup.ensure(tx, organizationId);
    await tx.farmSubscription.update({ where: { organizationId }, data: { planCode: 'FARM_COMMERCIAL', status: 'ACTIVE', currentPeriodEnd: FREE_PLAN_UNTIL, smsCredits: 0 } });
    await tx.farmSettings.update({ where: { organizationId }, data: { county: FARM_KIT.county } });
    await seedFarmLayout(tx, organizationId, branchId);
    await seedFarmSample(tx, organizationId, { phones: false });
  }

  private async seedConstruction(tx: Tx, organizationId: string, ownerId: string) {
    await this.conSetup.ensure(tx, organizationId);
    await tx.conSubscription.update({ where: { organizationId }, data: { planCode: 'CON_CONTRACTOR', status: 'ACTIVE', currentPeriodEnd: FREE_PLAN_UNTIL } });
    await tx.conProject.createMany({
      data: CONSTRUCTION_KIT.projects.map((x) => ({
        organizationId,
        code: x.code,
        name: x.name,
        worksClass: x.worksClass,
        contractSum: x.contractSum,
        location: x.location,
        county: CONSTRUCTION_KIT.county,
        status: x.status,
        startDate: startOfDay(x.startIn),
        completionDate: startOfDay(x.finishIn),
        createdBy: ownerId,
      })),
    });
  }
}
