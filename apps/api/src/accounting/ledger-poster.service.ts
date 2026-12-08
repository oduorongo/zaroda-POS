import { Injectable, Logger } from '@nestjs/common';
import { JournalKind, Prisma } from '@prisma/client';
import { TenantScopedPrismaService, TenantTx } from '../common/prisma/tenant-scoped-prisma.service';
import { getTenantStore } from '../common/tenant/tenant-context';
import { EXPENSE_CATEGORIES } from '../expenses/expense-categories';
import { nairobiDayOf } from '../reports/profit.util';
import { dayOf, LedgerBooksService } from './ledger-books.service';
import { claimableCents } from './vat-claim.util';
import {
  billCreditDraft,
  billDraft,
  billPaymentDraft,
  cancelFeeDraft,
  Draft,
  expenseDraft,
  fingerprint,
  folioMoneyDraft,
  layawayCompleteDraft,
  layawayPaymentDraft,
  payrollDraft,
  postingDate,
  provisionDraft,
  stockReceiptDraft,
  stockValueDraft,
  refundDraft,
  rentInvoiceDraft,
  rentPaymentDraft,
  reversed,
  saleDraft,
  installationDraft,
  saleIncomeSplit,
  SaleLineCents,
  leaseEndDraft,
  saleTaxCents,
  schoolChargeDraft,
  schoolReceiptDraft,
  openingReceivableDraft,
  openingPayableDraft,
  stockCountDraft,
  tipDraft,
  zarodaAdvertDraft,
  zarodaInvoiceDraft,
  zarodaPaymentDraft,
  zarodaSubscriptionDraft,
  toCents,
  wasteDraft,
  writeOffDraft,
  tailorWorkDraft,
  tailorPaymentDraft,
  pettyTopUpDraft,
  pettyCountDraft,
} from './ledger-posting.util';
import { farmBuyerPaymentDraft, farmDeliveryDraft, farmStockUseDraft, farmWagesDraft, livestockValueDraft } from './farm-posting.util';
import { FarmValuationService } from '../farm/farm-valuation.service';
import { CON_PAYMENT_LABEL, conPayrollDraft, conZarodaDraft, ipcReceiptDraft, materialIssueDraft, retentionDraft, subPaymentDraft, subValuationDraft } from './construction-posting.util';

const BATCH = 200;
const MAX_ROUNDS = 50;
const NAIROBI_OFFSET_MS = 3 * 3600_000; // Kenya keeps UTC+3 all year
const short = (id: string) => id.slice(0, 8);
/** A construction IPC is a sale whose clientId names its valuation: its entries belong to that project. Other sales get nothing. */
const ipcProject = async (tx: TenantTx, clientId: string | null) => {
  const valuationId = clientId?.startsWith('con-ipc-') ? clientId.slice('con-ipc-'.length) : null;
  const v = valuationId ? await tx.conValuation.findUnique({ where: { id: valuationId }, select: { projectId: true } }) : null;
  return v ? { projectId: v.projectId } : {};
};

interface Ctx {
  /** The start day as stored (UTC midnight), for comparing with date-only fields. */
  start: Date;
  startDay: string;
  /** The first instant of the start day in Nairobi, for comparing with times. */
  startAt: Date;
  /** The same two, ready for raw SQL: a time column (stored as UTC) and a date column. Compared as text casts, so the database's own time zone never shifts them. */
  since: Prisma.Sql;
  sinceDay: Prisma.Sql;
  lock: string | null;
  payrollPaidFrom: string;
  /** From when stock is kept equal to the shelves: the later of the books' start and the day this was switched on. */
  stockAt: Date;
  stockDay: string;
  stockSince: Prisma.Sql;
}

/** A kind of thing that is posted: which ones need (re)posting now, and what each one should say in the books (null: nothing). */
interface Source {
  type: string;
  candidates: (tx: TenantTx, c: Ctx) => Promise<string[]>;
  draft: (tx: TenantTx, id: string, c: Ctx) => Promise<Draft | null>;
}

/** A sale line in cents, marked when it is a service (done now, or to be fitted later). */
const saleLineCents = (l: { quantity: Prisma.Decimal; unitPrice: Prisma.Decimal; taxAmount: Prisma.Decimal; isService: boolean; fitLater: boolean }): SaleLineCents => ({
  netCents: toCents(Number(l.quantity) * Number(l.unitPrice)),
  taxCents: toCents(l.taxAmount),
  ...(l.isService ? { kind: l.fitLater ? ('later' as const) : ('service' as const) } : {}),
});
const ids = async (tx: TenantTx, q: Prisma.Sql): Promise<string[]> => (await tx.$queryRaw<{ id: string }[]>(q)).map((r) => r.id);
const unposted = (type: string) => Prisma.sql`NOT EXISTS (SELECT 1 FROM ledger_postings p WHERE p."sourceType" = ${type} AND p."sourceId" = t.id)`;
/** Sources already posted (with an entry standing) that now need another look. */
const postedWhere = (type: string, table: string, cond: Prisma.Sql) =>
  Prisma.sql`SELECT t.id FROM ledger_postings p JOIN ${Prisma.raw(`"${table}"`)} t ON t.id = p."sourceId" WHERE p."sourceType" = ${type} AND p."entryId" IS NOT NULL AND ${cond} LIMIT ${BATCH}`;
/** A follow-up (a bounce, a void) that is only posted when the original was. */
const originalPosted = (type: string) =>
  Prisma.sql`EXISTS (SELECT 1 FROM ledger_postings o WHERE o."sourceType" = ${type} AND o."sourceId" = t.id AND o."entryId" IS NOT NULL)`;
const dateKey = (d: Date) => d.toISOString().slice(0, 10);
/** An opening balance is dated where it was, but never before the books start. */
const openingDay = (d: Date, startDay: string) => (dateKey(d) < startDay ? startDay : dateKey(d));
/** The first instant of a Nairobi day. */
const dayStart = (day: string) => new Date(new Date(`${day}T00:00:00.000Z`).getTime() - NAIROBI_OFFSET_MS);
const nextDay = (day: string) => dateKey(new Date(new Date(`${day}T00:00:00.000Z`).getTime() + 86_400_000));
const sqlTime = (d: Date) => Prisma.sql`${d.toISOString().replace('T', ' ').replace('Z', '')}::timestamp`;
function stockStart(startAt: Date, stockFrom: Date) {
  const stockDay = nairobiDayOf(new Date(Math.max(startAt.getTime(), stockFrom.getTime())));
  return { stockAt: dayStart(stockDay), stockDay, stockSince: sqlTime(dayStart(stockDay)) };
}
/** What a delivery added to stock: each line received x what was paid for it (else the product's cost). */
const receivedCents = async (tx: TenantTx, receiptId: string) => {
  const [r] = await tx.$queryRaw<{ v: Prisma.Decimal | null }[]>(
    Prisma.sql`SELECT sum(t."quantityDelta" * coalesce(t."unitCost", v.cost, 0)) AS v FROM inventory_transactions t JOIN product_variants v ON v.id = t."variantId" WHERE t.type::text = 'RECEIPT' AND t."referenceId" = ${receiptId}`,
  );
  return toCents(r?.v ?? 0);
};
/** The stock on the shelves at an instant (quantity then x today's cost; nothing below zero). */
const shelfCents = async (tx: TenantTx, at: Date) => {
  const { organizationId } = getTenantStore();
  const [r] = await tx.$queryRaw<{ v: Prisma.Decimal | null }[]>(Prisma.sql`
    SELECT sum(greatest(i.quantity - coalesce(l.delta, 0), 0) * coalesce(v.cost, 0)) AS v
    FROM inventory_items i
    JOIN branches b ON b.id = i."branchId" AND b."organizationId" = ${organizationId}
    JOIN product_variants v ON v.id = i."variantId"
    LEFT JOIN (SELECT "branchId", "variantId", sum("quantityDelta") AS delta FROM inventory_transactions WHERE "createdAt" >= ${sqlTime(at)} GROUP BY 1, 2) l
      ON l."branchId" = i."branchId" AND l."variantId" = i."variantId"`);
  return toCents(r?.v ?? 0);
};
/** The Stock account in the books up to a day (before it, or through it). */
const bookedStockCents = async (tx: TenantTx, day: string, through: boolean) => {
  const { organizationId } = getTenantStore();
  const [r] = await tx.$queryRaw<{ v: Prisma.Decimal | null }[]>(Prisma.sql`
    SELECT sum(l.debit - l.credit) AS v FROM journal_lines l
    JOIN journal_entries e ON e.id = l."entryId"
    JOIN ledger_accounts a ON a.id = l."accountId" AND a."systemKey" = 'INVENTORY'
    WHERE l."organizationId" = ${organizationId} AND ${through ? Prisma.sql`e."entryDate" <= ${day}::date` : Prisma.sql`e."entryDate" < ${day}::date`}`);
  return toCents(r?.v ?? 0);
};
/** An account in the books up to and through a day. */
/** An account in the books through a day, leaving out one source's own entries (and their reversals) when it is being re-worked. */
const bookedCents = async (tx: TenantTx, key: string, day: string, without?: { type: string; id: string }) => {
  const { organizationId } = getTenantStore();
  const [r] = await tx.$queryRaw<{ v: Prisma.Decimal | null }[]>(Prisma.sql`
    SELECT sum(l.debit - l.credit) AS v FROM journal_lines l
    JOIN journal_entries e ON e.id = l."entryId"
    JOIN ledger_accounts a ON a.id = l."accountId" AND a."systemKey" = ${key}
    WHERE l."organizationId" = ${organizationId} AND e."entryDate" <= ${day}::date
      ${without ? Prisma.sql`AND NOT (e."sourceType" IS NOT DISTINCT FROM ${without.type} AND e."sourceId" IS NOT DISTINCT FROM ${without.id})` : Prisma.empty}`);
  return toCents(r?.v ?? 0);
};
const isFarm = async (tx: TenantTx) => (await tx.organization.findFirst({ select: { industryType: true } }))?.industryType === 'FARM';
const postedKeys = async (tx: TenantTx, type: string) =>
  new Set((await tx.ledgerPosting.findMany({ where: { sourceType: type }, select: { sourceId: true } })).map((p) => p.sourceId));
/** A bill's claimable VAT: its supplier's PIN and the eTIMS invoice number, or a link to KRA's invoice. */
const billVat = (b: { taxAmount: Prisma.Decimal; kraInvoiceNo: string | null; etimsInvoiceId: string | null; supplier: { kraPin: string | null } }) =>
  claimableCents({ taxCents: toCents(b.taxAmount), pin: b.supplier.kraPin, invoiceNo: b.kraInvoiceNo, linked: !!b.etimsInvoiceId });

/**
 * Posts what happened in each business to its books, a batch at a time, in the background. Each source (a sale, an expense...)
 * has one posting row holding a fingerprint of its journal; when the source changes (a sale voided, an expense corrected, a bill
 * voided) the old entry is reversed and, if anything is still owed to the books, a new one is posted. A cheque that bounces, a
 * write-off put back and a rent payment voided are their own postings, dated the day they happened.
 */
@Injectable()
export class LedgerPosterService {
  private readonly logger = new Logger(LedgerPosterService.name);

  constructor(
    private readonly tenantPrisma: TenantScopedPrismaService,
    private readonly books: LedgerBooksService,
    private readonly livestock: FarmValuationService,
  ) {}

  private readonly sources: Source[] = [
    {
      type: 'STOCK_RECEIPT',
      candidates: (tx, c) => ids(tx, Prisma.sql`SELECT t.id FROM goods_receipts t WHERE t."createdAt" >= ${c.stockSince} AND ${unposted('STOCK_RECEIPT')} ORDER BY t."createdAt" LIMIT ${BATCH}`),
      draft: async (tx, id) => {
        const r = await tx.goodsReceipt.findUnique({ where: { id }, include: { supplier: { select: { name: true } } } });
        if (!r) return null;
        return stockReceiptDraft({ date: nairobiDayOf(r.createdAt), branchId: r.branchId, reference: [r.receiptNumber, r.supplier?.name].filter(Boolean).join(' from '), valueCents: await receivedCents(tx, id) });
      },
    },
    {
      type: 'SALE',
      candidates: async (tx, c) => [
        ...(await ids(tx, Prisma.sql`SELECT t.id FROM sales t WHERE t.status::text = 'COMPLETED' AND t."createdAt" >= ${c.since} AND ${unposted('SALE')} ORDER BY t."createdAt" LIMIT ${BATCH}`)),
        ...(await ids(tx, postedWhere('SALE', 'sales', Prisma.sql`t.status::text = 'VOIDED'`))),
      ],
      draft: async (tx, id, c) => {
        const sale = await tx.sale.findUnique({
          where: { id },
          include: {
            lineItems: {
              select: {
                quantity: true,
                unitPrice: true,
                taxAmount: true,
                isService: true,
                fitLater: true,
                variant: { select: { cost: true } },
                ingredients: { select: { quantity: true, ingredientVariant: { select: { cost: true } } } },
              },
            },
            payments: { select: { method: true, amount: true } },
            roomSettlement: { select: { id: true } },
          },
        });
        if (!sale || sale.status !== 'COMPLETED' || sale.createdAt < c.startAt) return null;
        let cost = 0;
        for (const l of sale.lineItems) {
          if (l.isService) continue;
          if (l.ingredients.length > 0) {
            for (const i of l.ingredients) if (i.ingredientVariant.cost !== null) cost += Number(i.quantity) * Number(i.ingredientVariant.cost);
          } else if (l.variant.cost !== null) cost += Number(l.quantity) * Number(l.variant.cost);
        }
        return {
          ...saleDraft({
          date: nairobiDayOf(sale.createdAt),
          branchId: sale.branchId,
          reference: short(sale.id),
          totalCents: toCents(sale.total),
          lines: sale.lineItems.map(saleLineCents),
          payments: sale.payments.map((p) => ({ method: p.method, amountCents: toCents(p.amount) })),
          costCents: Math.round(cost * 100),
          settlement: !!sale.roomSettlement,
          }),
          ...(await ipcProject(tx, sale.clientId)),
        };
      },
    },
    {
      type: 'REFUND',
      candidates: (tx, c) => ids(tx, Prisma.sql`SELECT t.id FROM refunds t WHERE t."createdAt" >= ${c.since} AND ${unposted('REFUND')} ORDER BY t."createdAt" LIMIT ${BATCH}`),
      draft: async (tx, id) => {
        const r = await tx.refund.findUnique({
          where: { id },
          include: {
            sale: {
              include: {
                lineItems: { select: { quantity: true, unitPrice: true, taxAmount: true } },
                payments: { select: { method: true, amount: true } },
                roomSettlement: { select: { id: true } },
              },
            },
          },
        });
        if (!r) return null;
        const s = r.sale;
        const total = toCents(s.total);
        const main = [...s.payments].sort((a, b) => Number(b.amount) - Number(a.amount))[0]?.method ?? 'CASH';
        return {
          ...refundDraft({
          date: nairobiDayOf(r.createdAt),
          branchId: s.branchId,
          reference: short(s.id),
          amountCents: toCents(r.amount),
          saleTotalCents: total,
          saleTaxCents: saleTaxCents(total, s.lineItems.map((l) => ({ netCents: toCents(Number(l.quantity) * Number(l.unitPrice)), taxCents: toCents(l.taxAmount) }))),
          mainMethod: main,
          settlement: !!s.roomSettlement,
          }),
          ...(await ipcProject(tx, s.clientId)),
        };
      },
    },
    {
      // work sold to be done later, now done or called off: what was held for it becomes service income
      type: 'INSTALLATION',
      candidates: async (tx, c) => [
        ...(await ids(tx, Prisma.sql`SELECT t.id FROM installations t WHERE t.status::text <> 'PENDING' AND t."doneAt" >= ${c.since} AND ${unposted('INSTALLATION')} ORDER BY t."doneAt" LIMIT ${BATCH}`)),
        ...(await ids(tx, Prisma.sql`SELECT t.id FROM ledger_postings p JOIN installations t ON t.id = p."sourceId" JOIN sales s ON s.id = t."saleId" WHERE p."sourceType" = 'INSTALLATION' AND p."entryId" IS NOT NULL AND s.status::text = 'VOIDED' LIMIT ${BATCH}`)),
      ],
      draft: async (tx, id, c) => {
        const i = await tx.installation.findUnique({
          where: { id },
          include: { sale: { include: { lineItems: { select: { quantity: true, unitPrice: true, taxAmount: true, isService: true, fitLater: true } } } } },
        });
        // a sale from before the books started never held anything back, and a voided sale's hold is undone with it
        if (!i?.doneAt || i.status === 'PENDING' || i.sale.status !== 'COMPLETED' || i.sale.createdAt < c.startAt) return null;
        return installationDraft({
          date: nairobiDayOf(i.doneAt),
          branchId: i.branchId,
          reference: short(i.saleId),
          amountCents: saleIncomeSplit(toCents(i.sale.total), i.sale.lineItems.map(saleLineCents)).later,
          cancelled: i.status === 'CANCELLED',
        });
      },
    },
    {
      type: 'EXPENSE',
      candidates: async (tx, c) => [
        ...(await ids(tx, Prisma.sql`SELECT t.id FROM expenses t WHERE t."spentOn" >= ${c.sinceDay} AND ${unposted('EXPENSE')} ORDER BY t."createdAt" LIMIT ${BATCH}`)),
        ...(await ids(tx, Prisma.sql`SELECT t.id FROM ledger_postings p JOIN expenses t ON t.id = p."sourceId" WHERE p."sourceType" = 'EXPENSE' AND t."updatedAt" > p."updatedAt" LIMIT ${BATCH}`)),
        // deleted expenses: the posting is all that is left
        ...(await ids(
          tx,
          Prisma.sql`SELECT p."sourceId" AS id FROM ledger_postings p WHERE p."sourceType" = 'EXPENSE' AND p."entryId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM expenses e WHERE e.id = p."sourceId") LIMIT ${BATCH}`,
        )),
      ],
      draft: async (tx, id, c) => {
        const e = await tx.expense.findUnique({ where: { id } });
        if (!e || e.spentOn < c.start) return null;
        const label = EXPENSE_CATEGORIES.find((x) => x.key === e.category)?.label ?? e.category;
        return expenseDraft({
          date: dateKey(e.spentOn),
          branchId: e.branchId,
          category: e.category,
          label: e.description ? `${label} - ${e.description}` : label,
          amountCents: toCents(e.amount),
          taxCents: claimableCents({ taxCents: toCents(e.taxAmount), pin: e.supplierPin, invoiceNo: e.kraInvoiceNo, linked: !!e.etimsInvoiceId }),
          paidWith: e.paidWith,
        });
      },
    },
    {
      type: 'BILL',
      candidates: async (tx, c) => [
        ...(await ids(tx, Prisma.sql`SELECT t.id FROM supplier_bills t WHERE t."billDate" >= ${c.sinceDay} AND t.status::text <> 'VOID' AND NOT t."isOpening" AND ${unposted('BILL')} ORDER BY t."createdAt" LIMIT ${BATCH}`)),
        ...(await ids(tx, postedWhere('BILL', 'supplier_bills', Prisma.sql`t.status::text = 'VOID'`))),
        // the VAT on a bill becomes claimable (or stops being) when the bill or its supplier's PIN changes
        ...(await ids(tx, Prisma.sql`SELECT t.id FROM ledger_postings p JOIN supplier_bills t ON t.id = p."sourceId" JOIN suppliers s ON s.id = t."supplierId" WHERE p."sourceType" = 'BILL' AND t."taxAmount" > 0 AND (t."updatedAt" > p."updatedAt" OR s."updatedAt" > p."updatedAt") LIMIT ${BATCH}`)),
      ],
      draft: async (tx, id, c) => {
        const b = await tx.supplierBill.findUnique({ where: { id }, include: { supplier: { select: { name: true, kraPin: true } }, receipt: { select: { createdAt: true } } } });
        if (!b || b.status === 'VOID' || b.isOpening || b.billDate < c.start) return null;
        // a delivery booked as received (STOCK_RECEIPT): the bill clears what it is owed instead of adding the stock again
        const received = b.goodsReceiptId && b.receipt && b.receipt.createdAt >= c.stockAt ? await receivedCents(tx, b.goodsReceiptId) : 0;
        return billDraft({ date: dateKey(b.billDate), reference: b.billNumber, supplier: b.supplier.name, totalCents: toCents(b.total), taxCents: billVat(b), receivedCents: received });
      },
    },
    // brought in from before the business used Zaroda: posted however old, on the day the books start at the earliest
    {
      type: 'OPENING_BILL',
      candidates: async (tx) => [
        ...(await ids(tx, Prisma.sql`SELECT t.id FROM supplier_bills t WHERE t."isOpening" AND t.status::text <> 'VOID' AND ${unposted('OPENING_BILL')} ORDER BY t."createdAt" LIMIT ${BATCH}`)),
        ...(await ids(tx, postedWhere('OPENING_BILL', 'supplier_bills', Prisma.sql`t.status::text = 'VOID'`))),
      ],
      draft: async (tx, id, c) => {
        const b = await tx.supplierBill.findUnique({ where: { id }, include: { supplier: { select: { name: true } } } });
        if (!b || !b.isOpening || b.status === 'VOID') return null;
        return openingPayableDraft({ date: openingDay(b.billDate, c.startDay), reference: b.billNumber, party: b.supplier.name, amountCents: toCents(b.total) });
      },
    },
    {
      type: 'OPENING_INVOICE',
      candidates: async (tx) => [
        ...(await ids(tx, Prisma.sql`SELECT t.id FROM supplier_invoices t WHERE t."isOpening" AND t.status::text <> 'VOID' AND ${unposted('OPENING_INVOICE')} ORDER BY t."createdAt" LIMIT ${BATCH}`)),
        ...(await ids(tx, postedWhere('OPENING_INVOICE', 'supplier_invoices', Prisma.sql`t.status::text = 'VOID'`))),
      ],
      draft: async (tx, id, c) => {
        const i = await tx.supplierInvoice.findUnique({ where: { id }, include: { school: { select: { name: true } } } });
        if (!i || !i.isOpening || i.status === 'VOID') return null;
        return openingReceivableDraft({ date: openingDay(i.issueDate, c.startDay), reference: i.invoiceNumber, party: i.school.name, amountCents: toCents(i.total) });
      },
    },
    {
      type: 'SCHOOL_CHARGE',
      candidates: async (tx, c) => [
        ...(await ids(tx, Prisma.sql`SELECT t.id FROM supplier_invoices t WHERE t."bouncedPaymentId" IS NOT NULL AND t."issueDate" >= ${c.sinceDay} AND t.status::text <> 'VOID' AND ${unposted('SCHOOL_CHARGE')} ORDER BY t."createdAt" LIMIT ${BATCH}`)),
        ...(await ids(tx, postedWhere('SCHOOL_CHARGE', 'supplier_invoices', Prisma.sql`t.status::text = 'VOID'`))),
      ],
      draft: async (tx, id, c) => {
        const i = await tx.supplierInvoice.findUnique({ where: { id }, include: { school: { select: { name: true } } } });
        if (!i || !i.bouncedPaymentId || i.status === 'VOID' || i.issueDate < c.start) return null;
        return schoolChargeDraft({ date: dateKey(i.issueDate), reference: i.invoiceNumber, school: i.school.name, amountCents: toCents(i.total) });
      },
    },
    {
      type: 'BILL_CREDIT',
      candidates: (tx, c) => ids(tx, Prisma.sql`SELECT t.id FROM supplier_bill_credits t WHERE t."createdAt" >= ${c.since} AND ${unposted('BILL_CREDIT')} ORDER BY t."createdAt" LIMIT ${BATCH}`),
      draft: async (tx, id) => {
        const r = await tx.supplierBillCredit.findUnique({ where: { id }, include: { bill: { include: { supplier: { select: { name: true, kraPin: true } } } } } });
        if (!r) return null;
        return billCreditDraft({ date: nairobiDayOf(r.createdAt), reference: r.bill.billNumber, supplier: r.bill.supplier.name, amountCents: toCents(r.amount), taxCents: billVat(r.bill), totalCents: toCents(r.bill.total) });
      },
    },
    {
      type: 'BILL_PAYMENT',
      candidates: (tx, c) => ids(tx, Prisma.sql`SELECT t.id FROM supplier_bill_payments t WHERE t."paidAt" >= ${c.since} AND ${unposted('BILL_PAYMENT')} ORDER BY t."createdAt" LIMIT ${BATCH}`),
      draft: async (tx, id) => {
        const r = await tx.supplierBillPayment.findUnique({ where: { id }, include: { bill: { include: { supplier: { select: { name: true } } } } } });
        if (!r) return null;
        return billPaymentDraft({ date: nairobiDayOf(r.paidAt), reference: r.bill.billNumber, supplier: r.bill.supplier.name, amountCents: toCents(r.amount), method: r.method });
      },
    },
    {
      type: 'PAYROLL',
      candidates: (tx, c) => ids(tx, Prisma.sql`SELECT t.id FROM payroll_runs t WHERE t.status::text = 'PAID' AND t."paidAt" >= ${c.since} AND ${unposted('PAYROLL')} ORDER BY t."paidAt" LIMIT ${BATCH}`),
      draft: async (tx, id, c) => {
        const run = await tx.payrollRun.findUnique({ where: { id }, include: { payslips: true } });
        if (!run || run.status !== 'PAID' || !run.paidAt) return null;
        const sum = (f: (p: (typeof run.payslips)[number]) => unknown) => run.payslips.reduce((s, p) => s + toCents(f(p)), 0);
        return payrollDraft({
          date: nairobiDayOf(run.paidAt),
          period: `${dateKey(run.periodStart)} to ${dateKey(run.periodEnd)}`,
          grossCents: sum((p) => p.grossPay),
          payeCents: sum((p) => p.payeTax),
          nssfCents: sum((p) => p.nssfDeduction),
          shifCents: sum((p) => p.shifDeduction),
          housingCents: sum((p) => p.housingLevy),
          netCents: sum((p) => p.netPay),
          paidFrom: c.payrollPaidFrom,
        });
      },
    },
    {
      type: 'SCHOOL_RECEIPT',
      candidates: (tx, c) => ids(tx, Prisma.sql`SELECT t.id FROM supplier_payments t WHERE t."receivedOn" >= ${c.sinceDay} AND ${unposted('SCHOOL_RECEIPT')} ORDER BY t."createdAt" LIMIT ${BATCH}`),
      draft: async (tx, id) => {
        const r = await tx.supplierPayment.findUnique({ where: { id }, include: { school: { select: { name: true } } } });
        if (!r) return null;
        return schoolReceiptDraft({ date: dateKey(r.receivedOn), reference: r.receiptNumber, school: r.school.name, amountCents: toCents(r.amount), method: r.method });
      },
    },
    {
      type: 'SCHOOL_BOUNCE',
      candidates: (tx) =>
        ids(tx, Prisma.sql`SELECT t.id FROM supplier_payments t WHERE t.status::text = 'BOUNCED' AND t."bouncedAt" IS NOT NULL AND ${originalPosted('SCHOOL_RECEIPT')} AND ${unposted('SCHOOL_BOUNCE')} LIMIT ${BATCH}`),
      draft: async (tx, id) => {
        const r = await tx.supplierPayment.findUnique({ where: { id } });
        if (!r || r.status !== 'BOUNCED' || !r.bouncedAt) return null;
        return this.undo(tx, 'SCHOOL_RECEIPT', id, nairobiDayOf(r.bouncedAt), `Cheque bounced: receipt ${r.receiptNumber}`);
      },
    },
    {
      type: 'WRITE_OFF',
      candidates: (tx, c) =>
        ids(tx, Prisma.sql`SELECT t.id FROM school_write_offs t WHERE t.status::text IN ('APPROVED', 'REVERSED') AND t."decidedAt" >= ${c.since} AND ${unposted('WRITE_OFF')} ORDER BY t."decidedAt" LIMIT ${BATCH}`),
      draft: async (tx, id) => {
        const w = await tx.schoolWriteOff.findUnique({ where: { id }, include: { invoice: { select: { invoiceNumber: true } } } });
        if (!w || !w.decidedAt || (w.status !== 'APPROVED' && w.status !== 'REVERSED')) return null;
        return writeOffDraft({ date: nairobiDayOf(w.decidedAt), reference: w.invoice.invoiceNumber, amountCents: toCents(w.amount) });
      },
    },
    {
      type: 'WRITE_OFF_REVERSAL',
      candidates: (tx) =>
        ids(tx, Prisma.sql`SELECT t.id FROM school_write_offs t WHERE t.status::text = 'REVERSED' AND t."reversedAt" IS NOT NULL AND ${originalPosted('WRITE_OFF')} AND ${unposted('WRITE_OFF_REVERSAL')} LIMIT ${BATCH}`),
      draft: async (tx, id) => {
        const w = await tx.schoolWriteOff.findUnique({ where: { id }, include: { invoice: { select: { invoiceNumber: true } } } });
        if (!w || w.status !== 'REVERSED' || !w.reversedAt) return null;
        return this.undo(tx, 'WRITE_OFF', id, nairobiDayOf(w.reversedAt), `Write-off put back (${w.invoice.invoiceNumber})`);
      },
    },
    {
      type: 'PROVISION',
      candidates: (tx, c) => ids(tx, Prisma.sql`SELECT t.id FROM school_provision_entries t WHERE t."createdAt" >= ${c.since} AND ${unposted('PROVISION')} ORDER BY t."createdAt" LIMIT ${BATCH}`),
      draft: async (tx, id, c) => {
        const p = await tx.schoolProvisionEntry.findUnique({ where: { id } });
        if (!p) return null;
        const day = dateKey(p.asOf) < c.startDay ? c.startDay : dateKey(p.asOf);
        return provisionDraft({ date: day, changeCents: toCents(p.amount) - toCents(p.previous) });
      },
    },
    {
      type: 'RENT_INVOICE',
      candidates: (tx, c) => ids(tx, Prisma.sql`SELECT t.id FROM rental_invoices t WHERE t."createdAt" >= ${c.since} AND ${unposted('RENT_INVOICE')} ORDER BY t."createdAt" LIMIT ${BATCH}`),
      draft: async (tx, id) => {
        const r = await tx.rentalInvoice.findUnique({
          where: { id },
          include: { lease: { select: { unit: { select: { label: true } }, tenant: { select: { name: true } } } } },
        });
        if (!r) return null;
        const what = r.periodMonth ? dateKey(r.periodMonth).slice(0, 7) : (r.description ?? '');
        return rentInvoiceDraft({
          date: nairobiDayOf(r.createdAt),
          kind: r.kind,
          reference: `${r.lease.unit.label}, ${r.lease.tenant.name}${what ? `, ${what}` : ''}`,
          amountCents: toCents(r.amountDue),
        });
      },
    },
    {
      type: 'RENT_PAYMENT',
      candidates: (tx, c) => ids(tx, Prisma.sql`SELECT t.id FROM rental_payments t WHERE t."paidAt" >= ${c.sinceDay} AND ${unposted('RENT_PAYMENT')} ORDER BY t."createdAt" LIMIT ${BATCH}`),
      draft: async (tx, id) => {
        const r = await tx.rentalPayment.findUnique({ where: { id } });
        if (!r) return null;
        return rentPaymentDraft({ date: dateKey(r.paidAt), reference: r.receiptNumber, amountCents: toCents(r.amount), method: r.method });
      },
    },
    {
      type: 'RENT_PAYMENT_VOID',
      candidates: (tx) =>
        ids(tx, Prisma.sql`SELECT t.id FROM rental_payments t WHERE t."voidedAt" IS NOT NULL AND ${originalPosted('RENT_PAYMENT')} AND ${unposted('RENT_PAYMENT_VOID')} LIMIT ${BATCH}`),
      draft: async (tx, id) => {
        const r = await tx.rentalPayment.findUnique({ where: { id } });
        if (!r || !r.voidedAt) return null;
        return this.undo(tx, 'RENT_PAYMENT', id, nairobiDayOf(r.voidedAt), `Rent payment ${r.receiptNumber} voided`);
      },
    },
    {
      type: 'WASTE',
      candidates: (tx, c) =>
        ids(tx, Prisma.sql`SELECT t.id FROM waste_logs t WHERE t."totalCost" IS NOT NULL AND t."createdAt" >= ${c.since} AND ${unposted('WASTE')} ORDER BY t."createdAt" LIMIT ${BATCH}`),
      draft: async (tx, id) => {
        const w = await tx.wasteLog.findUnique({ where: { id }, include: { variant: { select: { name: true, product: { select: { name: true } } } } } });
        if (!w || w.totalCost === null) return null;
        const item = [w.variant.product.name, w.variant.name].filter(Boolean).join(' ');
        return wasteDraft({ date: nairobiDayOf(w.createdAt), branchId: w.branchId, label: `${item} x ${Number(w.quantity)} (${w.reason.toLowerCase()})`, costCents: toCents(w.totalCost) });
      },
    },
    {
      type: 'TAILOR_WORK',
      candidates: (tx, c) =>
        ids(tx, Prisma.sql`SELECT t.id FROM tailor_hand_ins t WHERE t."labourAmount" > 0 AND t."createdAt" >= ${c.since} AND ${unposted('TAILOR_WORK')} ORDER BY t."createdAt" LIMIT ${BATCH}`),
      draft: async (tx, id) => {
        const h = await tx.tailorHandIn.findUnique({
          where: { id },
          include: { job: { select: { jobNumber: true, branchId: true, tailor: { select: { name: true } }, variant: { select: { name: true, product: { select: { name: true } } } } } } },
        });
        if (!h || Number(h.labourAmount) <= 0) return null;
        const item = [h.job.variant.product.name, h.job.variant.name].filter(Boolean).join(' ');
        return tailorWorkDraft({ date: nairobiDayOf(h.createdAt), branchId: h.job.branchId, label: `${h.job.tailor.name}, ${h.goodQty} x ${item} (${h.job.jobNumber})`, amountCents: toCents(h.labourAmount) });
      },
    },
    {
      type: 'PETTY_CASH',
      candidates: async (tx, c) => [
        ...(await ids(tx, Prisma.sql`SELECT t.id FROM petty_cash_entries t WHERE t.kind::text IN ('TOP_UP', 'COUNT') AND t.amount <> 0 AND t."voidedAt" IS NULL AND t."occurredOn" >= ${c.sinceDay} AND ${unposted('PETTY_CASH')} ORDER BY t."createdAt" LIMIT ${BATCH}`)),
        // voided after it was posted: the entry is reversed
        ...(await ids(tx, postedWhere('PETTY_CASH', 'petty_cash_entries', Prisma.sql`t."voidedAt" IS NOT NULL`))),
      ],
      draft: async (tx, id) => {
        const e = await tx.pettyCashEntry.findUnique({ where: { id }, include: { box: { select: { name: true, branchId: true } } } });
        if (!e || e.voidedAt || Number(e.amount) === 0) return null;
        const base = { date: dateKey(e.occurredOn), branchId: e.box.branchId, box: e.box.name };
        if (e.kind === 'TOP_UP') return pettyTopUpDraft({ ...base, amountCents: toCents(e.amount), from: e.topUpFrom });
        if (e.kind === 'COUNT') return pettyCountDraft({ ...base, differenceCents: toCents(e.amount) });
        return null;
      },
    },
    {
      type: 'TAILOR_PAYMENT',
      candidates: async (tx, c) => [
        ...(await ids(tx, Prisma.sql`SELECT t.id FROM tailor_payments t WHERE t."voidedAt" IS NULL AND t."paidOn" >= ${c.sinceDay} AND ${unposted('TAILOR_PAYMENT')} ORDER BY t."createdAt" LIMIT ${BATCH}`)),
        // voided after it was posted: the entry is reversed
        ...(await ids(tx, postedWhere('TAILOR_PAYMENT', 'tailor_payments', Prisma.sql`t."voidedAt" IS NOT NULL`))),
      ],
      draft: async (tx, id) => {
        const p = await tx.tailorPayment.findUnique({ where: { id }, include: { tailor: { select: { name: true } } } });
        if (!p || p.voidedAt) return null;
        return tailorPaymentDraft({ date: dateKey(p.paidOn), tailor: p.tailor.name, amountCents: toCents(p.amount), method: p.method });
      },
    },
    {
      type: 'LAYAWAY_PAYMENT',
      candidates: (tx, c) => ids(tx, Prisma.sql`SELECT t.id FROM layaway_payments t WHERE t."createdAt" >= ${c.since} AND ${unposted('LAYAWAY_PAYMENT')} ORDER BY t."createdAt" LIMIT ${BATCH}`),
      draft: async (tx, id) => {
        const p = await tx.layawayPayment.findUnique({ where: { id }, include: { layaway: { include: { customer: { select: { name: true } } } } } });
        if (!p) return null;
        return layawayPaymentDraft({ date: nairobiDayOf(p.createdAt), branchId: p.layaway.branchId, reference: p.layaway.customer.name, amountCents: toCents(p.amount), method: p.method });
      },
    },
    {
      type: 'LAYAWAY_DONE',
      candidates: (tx, c) =>
        ids(tx, Prisma.sql`SELECT t.id FROM layaways t WHERE t.status::text = 'COMPLETED' AND t."completedAt" >= ${c.since} AND ${unposted('LAYAWAY_DONE')} ORDER BY t."completedAt" LIMIT ${BATCH}`),
      draft: async (tx, id) => {
        const l = await tx.layaway.findUnique({
          where: { id },
          include: { customer: { select: { name: true } }, lineItems: { include: { variant: { select: { cost: true } } } } },
        });
        if (!l || l.status !== 'COMPLETED' || !l.completedAt) return null;
        const cost = l.lineItems.reduce((s, i) => s + (i.variant.cost === null ? 0 : Number(i.quantity) * Number(i.variant.cost)), 0);
        return layawayCompleteDraft({
          date: nairobiDayOf(l.completedAt),
          branchId: l.branchId,
          reference: l.customer.name,
          totalCents: toCents(l.total),
          taxCents: l.lineItems.reduce((s, i) => s + toCents(i.taxAmount), 0),
          costCents: Math.round(cost * 100),
        });
      },
    },
    {
      type: 'FOLIO_MONEY',
      candidates: (tx, c) =>
        ids(
          tx,
          Prisma.sql`SELECT t.id FROM hotel_folio_entries t WHERE t.type::text IN ('PAYMENT', 'REFUND') AND t.method IS NOT NULL AND t."createdAt" >= ${c.since} AND ${unposted('FOLIO_MONEY')} ORDER BY t."createdAt" LIMIT ${BATCH}`,
        ),
      draft: async (tx, id) => {
        const e = await tx.hotelFolioEntry.findUnique({ where: { id }, include: { folio: { include: { booking: { select: { bookingNumber: true, guestName: true } } } } } });
        if (!e || !e.method || (e.type !== 'PAYMENT' && e.type !== 'REFUND')) return null;
        return folioMoneyDraft({
          date: nairobiDayOf(e.createdAt),
          reference: `${e.folio.booking.bookingNumber}, ${e.folio.booking.guestName}`,
          amountCents: toCents(e.amount),
          method: e.method,
          refund: e.type === 'REFUND',
        });
      },
    },
    {
      type: 'HOTEL_CANCEL_FEE',
      candidates: (tx, c) =>
        ids(
          tx,
          Prisma.sql`SELECT t.id FROM room_bookings t WHERE t.status::text IN ('CANCELLED', 'NO_SHOW') AND t."cancelFeeKept" > 0 AND t."cancelledAt" >= ${c.since} AND ${unposted('HOTEL_CANCEL_FEE')} ORDER BY t."cancelledAt" LIMIT ${BATCH}`,
        ),
      draft: async (tx, id) => {
        const b = await tx.roomBooking.findUnique({ where: { id }, select: { bookingNumber: true, guestName: true, cancelFeeKept: true, cancelledAt: true, status: true } });
        if (!b || !b.cancelledAt || !b.cancelFeeKept || (b.status !== 'CANCELLED' && b.status !== 'NO_SHOW')) return null;
        return cancelFeeDraft({ date: nairobiDayOf(b.cancelledAt), reference: `${b.bookingNumber}, ${b.guestName}`, feeCents: toCents(b.cancelFeeKept) });
      },
    },
    {
      type: 'TIP',
      candidates: async (tx, c) => [
        ...(await ids(
          tx,
          Prisma.sql`SELECT t.id FROM restaurant_sale_tips t JOIN sales s ON s.id = t."saleId" WHERE s.status::text = 'COMPLETED' AND t."createdAt" >= ${c.since} AND (t."tipAmount" > 0 OR t."serviceChargeAmount" > 0) AND ${unposted('TIP')} ORDER BY t."createdAt" LIMIT ${BATCH}`,
        )),
        ...(await ids(tx, Prisma.sql`SELECT t.id FROM ledger_postings p JOIN restaurant_sale_tips t ON t.id = p."sourceId" JOIN sales s ON s.id = t."saleId" WHERE p."sourceType" = 'TIP' AND p."entryId" IS NOT NULL AND s.status::text = 'VOIDED' LIMIT ${BATCH}`)),
      ],
      draft: async (tx, id) => {
        const t = await tx.restaurantSaleTip.findUnique({ where: { id }, include: { sale: { include: { payments: { select: { method: true, amount: true } } } } } });
        if (!t || t.sale.status !== 'COMPLETED') return null;
        const main = [...t.sale.payments].sort((a, b) => Number(b.amount) - Number(a.amount))[0]?.method ?? 'CASH';
        return tipDraft({ date: nairobiDayOf(t.createdAt), branchId: t.sale.branchId, reference: short(t.saleId), tipCents: toCents(t.tipAmount), serviceCents: toCents(t.serviceChargeAmount), mainMethod: main });
      },
    },
    {
      type: 'STOCK_COUNT',
      candidates: (tx, c) =>
        ids(tx, Prisma.sql`SELECT t.id FROM stock_takes t WHERE t.status::text = 'COMPLETED' AND t."completedAt" >= ${c.since} AND ${unposted('STOCK_COUNT')} ORDER BY t."completedAt" LIMIT ${BATCH}`),
      draft: async (tx, id) => {
        const s = await tx.stockTake.findUnique({ where: { id }, include: { branch: { select: { name: true } }, lines: { include: { variant: { select: { cost: true } } } } } });
        if (!s || s.status !== 'COMPLETED' || !s.completedAt) return null;
        let short_ = 0;
        let over = 0;
        for (const l of s.lines) {
          if (l.countedQuantity === null || l.variance === null || l.variant.cost === null) continue;
          const value = Math.round(Number(l.variance) * Number(l.variant.cost) * 100);
          if (value < 0) short_ += -value;
          else over += value;
        }
        return stockCountDraft({ date: nairobiDayOf(s.completedAt), branchId: s.branchId, reference: s.branch.name, shortCents: short_, overCents: over });
      },
    },
    {
      type: 'LEASE_END',
      candidates: (tx, c) =>
        ids(tx, Prisma.sql`SELECT t.id FROM rental_leases t WHERE t.status::text = 'ENDED' AND t."endedAt" >= ${c.sinceDay} AND ${unposted('LEASE_END')} ORDER BY t."endedAt" LIMIT ${BATCH}`),
      draft: async (tx, id) => {
        const l = await tx.rentalLease.findUnique({ where: { id }, include: { unit: { select: { label: true } }, tenant: { select: { name: true } } } });
        if (!l || l.status !== 'ENDED' || !l.endedAt) return null;
        const paid = await tx.rentalInvoice.aggregate({ where: { leaseId: id, kind: 'DEPOSIT' }, _sum: { amountPaid: true } });
        return leaseEndDraft({
          date: dateKey(l.endedAt),
          reference: `${l.unit.label}, ${l.tenant.name}`,
          paidCents: toCents(paid._sum.amountPaid),
          refundedCents: toCents(l.depositRefunded),
          method: l.depositRefundMethod,
        });
      },
    },
    {
      type: 'ZARODA_SUBSCRIPTION',
      candidates: (tx, c) =>
        ids(tx, Prisma.sql`SELECT t.id FROM subscription_payments t WHERE t."paidAt" >= ${c.since} AND ${unposted('ZARODA_SUBSCRIPTION')} ORDER BY t."paidAt" LIMIT ${BATCH}`),
      draft: async (tx, id) => {
        const p = await tx.subscriptionPayment.findUnique({ where: { id } });
        if (!p) return null;
        return zarodaSubscriptionDraft({ date: nairobiDayOf(p.paidAt), amountCents: toCents(p.amount), method: p.method });
      },
    },
    {
      type: 'ZARODA_INVOICE',
      candidates: async (tx, c) => [
        ...(await ids(tx, Prisma.sql`SELECT t.id FROM commission_invoices t WHERE t.status::text IN ('ISSUED', 'PAID') AND t."issuedAt" >= ${c.since} AND ${unposted('ZARODA_INVOICE')} ORDER BY t."issuedAt" LIMIT ${BATCH}`)),
        ...(await ids(tx, postedWhere('ZARODA_INVOICE', 'commission_invoices', Prisma.sql`t.status::text = 'WAIVED'`))),
      ],
      draft: async (tx, id) => {
        const i = await tx.commissionInvoice.findUnique({ where: { id } });
        if (!i || i.status === 'WAIVED') return null;
        const fee = i.kind === 'DAILY_FEE';
        return zarodaInvoiceDraft({
          date: nairobiDayOf(i.issuedAt),
          reference: i.invoiceNumber,
          amountCents: i.amountDue > 0 ? i.amountDue * 100 : toCents(i.commissionTotal),
          passOn: fee,
          label: fee ? 'shopper convenience fees collected for ZARODA' : `commission for ${i.periodMonth}`,
        });
      },
    },
    {
      type: 'ZARODA_INVOICE_PAID',
      candidates: (tx, c) =>
        ids(tx, Prisma.sql`SELECT t.id FROM commission_invoices t WHERE t.status::text = 'PAID' AND t."paidAt" >= ${c.since} AND ${unposted('ZARODA_INVOICE_PAID')} ORDER BY t."paidAt" LIMIT ${BATCH}`),
      draft: async (tx, id) => {
        const i = await tx.commissionInvoice.findUnique({ where: { id } });
        if (!i || i.status !== 'PAID' || !i.paidAt) return null;
        return zarodaPaymentDraft({ date: nairobiDayOf(i.paidAt), reference: i.invoiceNumber, amountCents: i.amountDue > 0 ? i.amountDue * 100 : toCents(i.commissionTotal), method: i.paymentMethod });
      },
    },
    {
      type: 'ZARODA_RENTAL_INVOICE',
      candidates: async (tx, c) => [
        ...(await ids(tx, Prisma.sql`SELECT t.id FROM rental_platform_invoices t WHERE t.status::text IN ('ISSUED', 'PAID') AND t."issuedAt" >= ${c.since} AND ${unposted('ZARODA_RENTAL_INVOICE')} ORDER BY t."issuedAt" LIMIT ${BATCH}`)),
        ...(await ids(tx, postedWhere('ZARODA_RENTAL_INVOICE', 'rental_platform_invoices', Prisma.sql`t.status::text = 'WAIVED'`))),
      ],
      draft: async (tx, id) => {
        const i = await tx.rentalPlatformInvoice.findUnique({ where: { id } });
        if (!i || i.status === 'WAIVED') return null;
        return zarodaInvoiceDraft({
          date: nairobiDayOf(i.issuedAt),
          reference: i.invoiceNumber,
          amountCents: i.amountDue * 100,
          passOn: false,
          label: i.kind === 'COLLECTION_FEE' ? `rent collection fee for ${i.invoiceMonth}` : `rental plan for ${i.invoiceMonth}`,
        });
      },
    },
    {
      type: 'ZARODA_RENTAL_INVOICE_PAID',
      candidates: (tx, c) =>
        ids(tx, Prisma.sql`SELECT t.id FROM rental_platform_invoices t WHERE t.status::text = 'PAID' AND t."paidAt" >= ${c.since} AND ${unposted('ZARODA_RENTAL_INVOICE_PAID')} ORDER BY t."paidAt" LIMIT ${BATCH}`),
      draft: async (tx, id) => {
        const i = await tx.rentalPlatformInvoice.findUnique({ where: { id } });
        if (!i || i.status !== 'PAID' || !i.paidAt) return null;
        return zarodaPaymentDraft({ date: nairobiDayOf(i.paidAt), reference: i.invoiceNumber, amountCents: i.amountDue * 100, method: i.paymentMethod });
      },
    },
    {
      type: 'ZARODA_ADVERT',
      candidates: (tx, c) =>
        ids(tx, Prisma.sql`SELECT t.id FROM rental_listing_payments t WHERE t.status = 'PAID' AND t."paidAt" >= ${c.since} AND ${unposted('ZARODA_ADVERT')} ORDER BY t."paidAt" LIMIT ${BATCH}`),
      draft: async (tx, id) => {
        const p = await tx.rentalListingPayment.findUnique({ where: { id } });
        if (!p || p.status !== 'PAID' || !p.paidAt) return null;
        const n = Math.max(1, p.listingIds.length);
        return zarodaAdvertDraft({ date: nairobiDayOf(p.paidAt), reference: `${n} advert${n === 1 ? '' : 's'}${p.paymentReference ? `, ${p.paymentReference}` : ''}`, amountCents: p.amount * 100 });
      },
    },
    // ── Construction (IPCs are sales on account and post as SALE / REFUND) ──
    {
      type: 'CON_RETENTION',
      candidates: (tx, c) => ids(tx, Prisma.sql`SELECT t.id FROM con_retention_ledger t WHERE t."createdAt" >= ${c.since} AND ${unposted('CON_RETENTION')} ORDER BY t."createdAt" LIMIT ${BATCH}`),
      draft: async (tx, id, c) => {
        const r = await tx.conRetentionEntry.findUnique({ where: { id }, include: { project: { select: { code: true } } } });
        if (!r || r.createdAt < c.startAt) return null;
        return retentionDraft({ date: nairobiDayOf(r.createdAt), projectId: r.projectId, type: r.type, project: r.project.code, reason: r.reason ?? '', amountCents: toCents(r.amount) });
      },
    },
    {
      type: 'CON_IPC_RECEIPT',
      candidates: (tx, c) => ids(tx, Prisma.sql`SELECT t.id FROM con_valuation_receipts t WHERE t."receivedAt" >= ${c.sinceDay} AND ${unposted('CON_IPC_RECEIPT')} ORDER BY t."createdAt" LIMIT ${BATCH}`),
      draft: async (tx, id, c) => {
        const r = await tx.conValuationReceipt.findUnique({ where: { id }, include: { valuation: { select: { number: true, projectId: true, project: { select: { code: true } } } } } });
        if (!r || r.receivedAt < c.start) return null;
        return ipcReceiptDraft({ date: dateKey(r.receivedAt), projectId: r.valuation.projectId, kind: r.kind, reference: `${r.valuation.project.code} IPC ${r.valuation.number}${r.reference ? ` (${r.reference})` : r.certificateNo ? ` (${r.certificateNo})` : ''}`, amountCents: toCents(r.amount), method: r.method });
      },
    },
    {
      type: 'CON_PAYROLL',
      candidates: (tx, c) => ids(tx, Prisma.sql`SELECT t.id FROM con_payroll_runs t WHERE t.status::text = 'PAID' AND t."paidAt" >= ${c.since} AND ${unposted('CON_PAYROLL')} ORDER BY t."paidAt" LIMIT ${BATCH}`),
      draft: async (tx, id, c) => {
        const run = await tx.conPayrollRun.findUnique({ where: { id }, include: { lines: true, project: { select: { code: true } } } });
        if (!run || run.status !== 'PAID' || !run.paidAt || run.paidAt < c.startAt) return null;
        const sum = (f: (l: (typeof run.lines)[number]) => unknown) => run.lines.reduce((a, l) => a + toCents(f(l)), 0);
        return conPayrollDraft({
          date: nairobiDayOf(run.paidAt), projectId: run.projectId, reference: `${run.project.code} ${run.number} (${dateKey(run.periodStart)} to ${dateKey(run.periodEnd)})`,
          grossCents: sum((l) => l.gross), payeCents: sum((l) => l.paye), nssfCents: sum((l) => l.nssf), shifCents: sum((l) => l.shif), housingCents: sum((l) => l.housingLevy),
          paid: run.lines.map((l) => ({ method: l.method ?? 'CASH', netCents: toCents(l.net) })),
        });
      },
    },
    {
      type: 'CON_SUB_VALUATION',
      candidates: (tx, c) => ids(tx, Prisma.sql`SELECT t.id FROM con_sub_valuations t WHERE t.status::text IN ('APPROVED', 'PAID') AND t."approvedAt" >= ${c.since} AND ${unposted('CON_SUB_VALUATION')} ORDER BY t."approvedAt" LIMIT ${BATCH}`),
      draft: async (tx, id, c) => {
        const v = await tx.conSubValuation.findUnique({ where: { id }, include: { subcontract: { select: { ref: true, projectId: true, party: { select: { name: true } } } } } });
        if (!v || !v.approvedAt || v.approvedAt < c.startAt) return null;
        const prev = await tx.conSubValuation.findFirst({ where: { subcontractId: v.subcontractId, number: { lt: v.number }, status: { in: ['APPROVED', 'PAID'] } }, orderBy: { number: 'desc' } });
        return subValuationDraft({
          date: nairobiDayOf(v.approvedAt), projectId: v.subcontract.projectId, reference: `${v.subcontract.ref} no. ${v.number} - ${v.subcontract.party.name}`,
          workCents: toCents(v.grossToDate) - toCents(prev?.grossToDate), retentionCents: toCents(v.retention) - toCents(prev?.retention),
        });
      },
    },
    {
      type: 'CON_SUB_PAID',
      candidates: (tx, c) => ids(tx, Prisma.sql`SELECT t.id FROM con_sub_valuations t WHERE t.status::text = 'PAID' AND t."paidAt" >= ${c.since} AND ${unposted('CON_SUB_PAID')} AND ${originalPosted('CON_SUB_VALUATION')} ORDER BY t."paidAt" LIMIT ${BATCH}`),
      draft: async (tx, id) => {
        const v = await tx.conSubValuation.findUnique({ where: { id }, include: { subcontract: { select: { ref: true, projectId: true, party: { select: { name: true } } } } } });
        if (!v || v.status !== 'PAID' || !v.paidAt) return null;
        return subPaymentDraft({ date: nairobiDayOf(v.paidAt), projectId: v.subcontract.projectId, reference: `${v.subcontract.ref} no. ${v.number} - ${v.subcontract.party.name}${v.paymentRef ? ` (${v.paymentRef})` : ''}`, amountCents: toCents(v.netDue) });
      },
    },
    {
      type: 'CON_MATERIAL',
      candidates: (tx, c) => ids(tx, Prisma.sql`SELECT t.id FROM con_material_issues t WHERE t."issuedAt" >= ${c.sinceDay} AND ${unposted('CON_MATERIAL')} ORDER BY t."createdAt" LIMIT ${BATCH}`),
      draft: async (tx, id, c) => {
        const m = await tx.conMaterialIssue.findUnique({ where: { id }, include: { project: { select: { code: true, branchId: true } }, variant: { select: { cost: true, name: true, product: { select: { name: true } } } } } });
        if (!m || m.issuedAt < c.start) return null;
        // valued at the product's cost (weighted average of deliveries) when it is first posted
        return materialIssueDraft({
          date: dateKey(m.issuedAt), projectId: m.projectId, branchId: m.project.branchId, kind: m.kind,
          label: `${m.project.code} ${m.variant.product.name}${m.variant.name ? ` ${m.variant.name}` : ''} x ${Number(m.qty)}`, costCents: Math.round(Number(m.qty) * Number(m.variant.cost ?? 0) * 100),
        });
      },
    },
    {
      type: 'ZARODA_CON_PAYMENT',
      candidates: (tx, c) => ids(tx, Prisma.sql`SELECT t.id FROM con_subscription_payments t WHERE t.status::text = 'PAID' AND t."paidAt" >= ${c.since} AND ${unposted('ZARODA_CON_PAYMENT')} ORDER BY t."paidAt" LIMIT ${BATCH}`),
      draft: async (tx, id) => {
        const p = await tx.conSubscriptionPayment.findUnique({ where: { id } });
        if (!p || p.status !== 'PAID' || !p.paidAt) return null;
        return conZarodaDraft({ date: nairobiDayOf(p.paidAt), label: `${CON_PAYMENT_LABEL[p.purpose]}${p.receipt ? ` (${p.receipt})` : ''}`, amountCents: toCents(p.amount), method: p.method });
      },
    },
    {
      type: 'ZARODA_FARM_PAYMENT',
      candidates: (tx, c) => ids(tx, Prisma.sql`SELECT t.id FROM farm_subscription_payments t WHERE t.status::text = 'PAID' AND t."paidAt" >= ${c.since} AND ${unposted('ZARODA_FARM_PAYMENT')} ORDER BY t."paidAt" LIMIT ${BATCH}`),
      draft: async (tx, id) => {
        const p = await tx.farmSubscriptionPayment.findUnique({ where: { id } });
        if (!p || p.status !== 'PAID' || !p.paidAt) return null;
        const label = p.purpose === 'PLAN' ? `Zaroda Shamba plan` : p.purpose === 'SMS' ? 'SMS bundle' : 'Wage payout fees';
        return conZarodaDraft({ date: nairobiDayOf(p.paidAt), label: `${label}${p.receipt ? ` (${p.receipt})` : ''}`, amountCents: toCents(p.amount), method: p.method });
      },
    },
    // ── Farms (Zaroda Shamba): wages, credit deliveries and their payments, feed fed and field inputs used ──
    {
      type: 'FARM_WAGES',
      candidates: (tx, c) => ids(tx, Prisma.sql`SELECT t.id FROM farm_wage_runs t WHERE t.status::text = 'PAID' AND t."paidAt" >= ${c.since} AND ${unposted('FARM_WAGES')} ORDER BY t."paidAt" LIMIT ${BATCH}`),
      draft: async (tx, id, c) => {
        const run = await tx.farmWageRun.findUnique({ where: { id } });
        if (!run || run.status !== 'PAID' || !run.paidAt || run.paidAt < c.startAt) return null;
        const lines = await tx.farmWageLine.findMany({ where: { runId: id } });
        const sum = (f: (l: (typeof lines)[number]) => unknown) => lines.reduce((a, l) => a + toCents(f(l)), 0);
        return farmWagesDraft({
          date: nairobiDayOf(run.paidAt), reference: `${run.number} (${dateKey(run.periodStart)} to ${dateKey(run.periodEnd)})`,
          grossCents: sum((l) => l.gross), payeCents: sum((l) => l.paye), nssfCents: sum((l) => l.nssf), shifCents: sum((l) => l.shif), housingCents: sum((l) => l.housingLevy),
          paid: lines.map((l) => ({ method: l.method ?? 'CASH', netCents: toCents(l.net) })),
        });
      },
    },
    {
      type: 'FARM_DELIVERY',
      candidates: async (tx, c) => [
        ...(await ids(tx, Prisma.sql`SELECT t.id FROM farm_deliveries t WHERE t."voidedAt" IS NULL AND t.date >= ${c.sinceDay} AND ${unposted('FARM_DELIVERY')} ORDER BY t."createdAt" LIMIT ${BATCH}`)),
        ...(await ids(tx, postedWhere('FARM_DELIVERY', 'farm_deliveries', Prisma.sql`t."voidedAt" IS NOT NULL`))),
      ],
      draft: async (tx, id, c) => {
        const d = await tx.farmDelivery.findUnique({ where: { id } });
        if (!d || d.voidedAt || d.date < c.start) return null;
        const [buyer, variant] = await Promise.all([
          tx.farmBuyer.findUnique({ where: { id: d.buyerId }, select: { name: true } }),
          tx.productVariant.findUnique({ where: { id: d.variantId }, select: { cost: true, product: { select: { name: true } } } }),
        ]);
        return farmDeliveryDraft({
          date: dateKey(d.date), branchId: d.stockBranchId, reference: `${buyer?.name ?? 'buyer'}, ${Number(d.quantity)} ${variant?.product.name ?? ''}${d.slipNo ? ` (slip ${d.slipNo})` : ''}`,
          amountCents: toCents(d.amount), costCents: Math.round(Number(d.quantity) * Number(variant?.cost ?? 0) * 100),
        });
      },
    },
    {
      type: 'FARM_BUYER_PAYMENT',
      candidates: async (tx, c) => [
        ...(await ids(tx, Prisma.sql`SELECT t.id FROM farm_buyer_payments t WHERE t."voidedAt" IS NULL AND t.date >= ${c.sinceDay} AND ${unposted('FARM_BUYER_PAYMENT')} ORDER BY t."createdAt" LIMIT ${BATCH}`)),
        ...(await ids(tx, postedWhere('FARM_BUYER_PAYMENT', 'farm_buyer_payments', Prisma.sql`t."voidedAt" IS NOT NULL`))),
      ],
      draft: async (tx, id, c) => {
        const p = await tx.farmBuyerPayment.findUnique({ where: { id } });
        if (!p || p.voidedAt || p.date < c.start) return null;
        const buyer = await tx.farmBuyer.findUnique({ where: { id: p.buyerId }, select: { name: true } });
        return farmBuyerPaymentDraft({ date: dateKey(p.date), reference: `${buyer?.name ?? 'buyer'}${p.reference ? ` (${p.reference})` : ''}`, amountCents: toCents(p.amount), method: p.method });
      },
    },
    {
      type: 'FARM_FEEDING',
      candidates: async (tx, c) => [
        ...(await ids(tx, Prisma.sql`SELECT t.id FROM farm_feedings t WHERE t."voidedAt" IS NULL AND t.cost > 0 AND t.date >= ${c.sinceDay} AND ${unposted('FARM_FEEDING')} ORDER BY t."createdAt" LIMIT ${BATCH}`)),
        ...(await ids(tx, postedWhere('FARM_FEEDING', 'farm_feedings', Prisma.sql`t."voidedAt" IS NOT NULL`))),
      ],
      draft: async (tx, id, c) => {
        const f = await tx.farmFeeding.findUnique({ where: { id } });
        if (!f || f.voidedAt || f.date < c.start || Number(f.cost) <= 0) return null;
        const v = await tx.productVariant.findUnique({ where: { id: f.variantId }, select: { product: { select: { name: true } } } });
        return farmStockUseDraft({ date: dateKey(f.date), branchId: f.stockBranchId, kind: 'FEED', reference: `${Number(f.kg)} kg ${v?.product.name ?? 'feed'}`, costCents: toCents(f.cost) });
      },
    },
    {
      type: 'FARM_CROP_INPUT',
      candidates: async (tx, c) => [
        ...(await ids(tx, Prisma.sql`SELECT t.id FROM farm_crop_activities t WHERE t."voidedAt" IS NULL AND t."inputVariantId" IS NOT NULL AND t."inputCost" > 0 AND t.date >= ${c.sinceDay} AND ${unposted('FARM_CROP_INPUT')} ORDER BY t."createdAt" LIMIT ${BATCH}`)),
        ...(await ids(tx, postedWhere('FARM_CROP_INPUT', 'farm_crop_activities', Prisma.sql`t."voidedAt" IS NOT NULL`))),
      ],
      draft: async (tx, id, c) => {
        const a = await tx.farmCropActivity.findUnique({ where: { id } });
        if (!a || a.voidedAt || !a.inputVariantId || a.date < c.start || Number(a.inputCost) <= 0) return null;
        const s = await tx.farmCropSeason.findUnique({ where: { id: a.seasonId }, select: { crop: true } });
        return farmStockUseDraft({ date: dateKey(a.date), branchId: a.stockBranchId, kind: 'INPUTS', reference: `${s?.crop ?? 'crop'}: ${a.product ?? a.kind.toLowerCase()}`, costCents: toCents(a.inputCost) });
      },
    },
    // Last, once everything else is in: stock in the books kept equal to the shelves.
    {
      type: 'STOCK_OPENING',
      candidates: async (tx) => ((await postedKeys(tx, 'STOCK_OPENING')).has('opening') ? [] : ['opening']),
      draft: async (tx, _id, c) => {
        const diff = (await shelfCents(tx, c.stockAt)) - (await bookedStockCents(tx, c.stockDay, false));
        return Math.abs(diff) < 100 ? null : stockValueDraft({ date: c.stockDay, diffCents: diff, opening: true });
      },
    },
    {
      type: 'LIVESTOCK_OPENING',
      candidates: async (tx) => (!(await isFarm(tx)) || (await postedKeys(tx, 'LIVESTOCK_OPENING')).has('opening') ? [] : ['opening']),
      draft: async (tx, _id, c) => {
        const diff = toCents(await this.livestock.totalInTx(tx)) - (await bookedCents(tx, 'LIVESTOCK', c.stockDay));
        return Math.abs(diff) < 100 ? null : livestockValueDraft({ date: c.stockDay, diffCents: diff, opening: true });
      },
    },
    {
      type: 'LIVESTOCK_VALUE',
      candidates: async (tx, c) => {
        if (!(await postedKeys(tx, 'LIVESTOCK_OPENING')).has('opening')) return [];
        // past days once; today on every pass, so a new rate or weight reaches the books at once (re-posted when it changes)
        const done = await postedKeys(tx, 'LIVESTOCK_VALUE');
        const today = nairobiDayOf(new Date());
        const days: string[] = [];
        for (let d = c.stockDay; d <= today && days.length < BATCH; d = nextDay(d)) if (d === today || !done.has(d)) days.push(d);
        return days;
      },
      draft: async (tx, day) => {
        const diff = toCents(await this.livestock.totalInTx(tx)) - (await bookedCents(tx, 'LIVESTOCK', day, { type: 'LIVESTOCK_VALUE', id: day }));
        return Math.abs(diff) < 100 ? null : livestockValueDraft({ date: day, diffCents: diff, opening: false });
      },
    },
    {
      type: 'STOCK_VALUE',
      candidates: async (tx, c) => {
        if (!(await postedKeys(tx, 'STOCK_OPENING')).has('opening')) return [];
        const done = await postedKeys(tx, 'STOCK_VALUE');
        const today = nairobiDayOf(new Date());
        const days: string[] = [];
        for (let d = c.stockDay; d < today && days.length < BATCH; d = nextDay(d)) if (!done.has(d)) days.push(d);
        return days;
      },
      draft: async (tx, day) => {
        const diff = (await shelfCents(tx, dayStart(nextDay(day)))) - (await bookedStockCents(tx, day, true));
        return Math.abs(diff) < 100 ? null : stockValueDraft({ date: day, diffCents: diff, opening: false });
      },
    },
  ];

  /** A follow-up that undoes exactly what the original posted (null when the original posted nothing). */
  private async undo(tx: TenantTx, originalType: string, id: string, date: string, memo: string): Promise<Draft | null> {
    const { organizationId } = getTenantStore();
    const original = await tx.ledgerPosting.findUnique({ where: { organizationId_sourceType_sourceId: { organizationId, sourceType: originalType, sourceId: id } } });
    if (!original?.entryId) return null;
    return { date, memo, lines: reversed(await this.books.linesOf(tx, original.entryId)) };
  }

  /** Brings one source's posting up to date. Returns what was done. */
  private async apply(tx: TenantTx, source: Source, id: string, c: Ctx): Promise<'same' | 'posted' | 'reversed' | 'reposted'> {
    const { organizationId } = getTenantStore();
    const draft = await source.draft(tx, id, c);
    const wanted = draft && draft.lines.length > 0 ? draft : null;
    const fp = fingerprint(wanted);
    const key = { organizationId_sourceType_sourceId: { organizationId, sourceType: source.type, sourceId: id } };
    const existing = await tx.ledgerPosting.findUnique({ where: key });
    if (existing && existing.fingerprint === fp) {
      await tx.ledgerPosting.update({ where: { id: existing.id }, data: { fingerprint: fp } }); // marks it as looked at
      return 'same';
    }
    if (existing?.entryId) {
      const old = await tx.journalEntry.findUniqueOrThrow({ where: { id: existing.entryId } });
      await this.books.reverse(tx, old.id, postingDate(dayOf(old.entryDate)!, c.lock), `Undo: ${old.memo}`);
    }
    let entryId: string | null = null;
    if (wanted) {
      const entry = await this.books.write(tx, {
        date: postingDate(wanted.date, c.lock),
        kind: JournalKind.AUTO,
        memo: wanted.memo,
        sourceType: source.type,
        sourceId: id,
        branchId: wanted.branchId ?? null,
        projectId: wanted.projectId ?? null,
        lines: wanted.lines,
      });
      entryId = entry.id;
    }
    await tx.ledgerPosting.upsert({
      where: key,
      create: { organizationId, sourceType: source.type, sourceId: id, fingerprint: fp, entryId },
      update: { fingerprint: fp, entryId },
    });
    if (!existing) return 'posted';
    return wanted ? 'reposted' : 'reversed';
  }

  /** One pass for the current business. Each source is brought up to date in its own small transaction, so one problem never blocks the rest. */
  async runPass() {
    const result = { posted: 0, reposted: 0, reversed: 0, failed: 0 };
    let lastError: string | null = null;
    const c = await this.tenantPrisma.run(async (tx) => {
      const s = await this.books.settings(tx);
      const startDay = dayOf(s.startDate)!;
      const startAt = new Date(new Date(`${startDay}T00:00:00.000Z`).getTime() - NAIROBI_OFFSET_MS);
      return {
        start: s.startDate,
        startDay,
        startAt,
        since: Prisma.sql`${startAt.toISOString().replace('T', ' ').replace('Z', '')}::timestamp`,
        sinceDay: Prisma.sql`${startDay}::date`,
        lock: dayOf(s.lockDate),
        payrollPaidFrom: s.payrollPaidFrom,
        ...stockStart(startAt, s.stockFrom),
      } satisfies Ctx;
    });
    for (const source of this.sources) {
      // a batch at a time until nothing is left (a business opening its books on old records may have thousands)
      for (let round = 0; round < MAX_ROUNDS; round++) {
        let todo: string[];
        try {
          todo = [...new Set(await this.tenantPrisma.run((tx) => source.candidates(tx, c)))];
        } catch (e) {
          result.failed++;
          lastError = `${source.type}: ${(e as Error).message}`;
          this.logger.warn({ err: e, source: source.type }, 'Finding what to post failed');
          break;
        }
        let progress = 0;
        for (const id of todo) {
          try {
            const done = await this.tenantPrisma.run(async (tx) => {
              await this.books.lock(tx);
              return this.apply(tx, source, id, c);
            });
            progress++;
            if (done !== 'same') result[done]++;
          } catch (e) {
            result.failed++;
            lastError = `${source.type} ${short(id)}: ${(e as Error).message}`;
            this.logger.warn({ err: e, source: source.type, id }, 'Posting to the books failed');
          }
        }
        // a short batch was the last one; a batch where everything failed would only fail again
        if (todo.length < BATCH || progress === 0) break;
      }
    }
    await this.tenantPrisma.run((tx) =>
      tx.ledgerSettings.update({
        where: { organizationId: getTenantStore().organizationId },
        data: { lastPassAt: new Date(), ...(result.failed > 0 ? { lastPassNote: lastError?.slice(0, 500) } : result.posted + result.reposted + result.reversed > 0 ? { lastPassNote: null } : {}) },
      }),
    );
    return result;
  }
}
