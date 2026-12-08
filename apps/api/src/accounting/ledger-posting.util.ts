// What each thing that happens in the business means in the books: the journal lines for a sale, a refund, an expense, a supplier's
// bill and its payment, a payroll run, a school's receipt, rent... Plain functions on amounts in cents, tested without a database.
// Every draft balances (debits = credits); the poster refuses one that does not.
import { createHash } from 'crypto';
import { AccountKey, expenseAccount } from './ledger-chart';

export interface DraftLine {
  /** A system account key: one of the business chart's (AccountKey) or, in ZARODA's own books, the platform chart's. */
  account: string;
  debit: number; // cents
  credit: number; // cents
}

export interface Draft {
  /** The day it belongs to (YYYY-MM-DD, Nairobi). */
  date: string;
  memo: string;
  branchId?: string | null;
  /** Construction project (left out everywhere else, so other fingerprints never change). */
  projectId?: string | null;
  lines: DraftLine[];
}

export const toCents = (v: unknown): number => Math.round(Number(v ?? 0) * 100);

/**
 * Tidies a set of lines: same account on the same side added together, an account on both sides netted to one side, zero lines
 * dropped, and a stable order (so the same posting always has the same fingerprint).
 */
export function tidy(lines: DraftLine[]): DraftLine[] {
  const net = new Map<string, number>();
  for (const l of lines) net.set(l.account, (net.get(l.account) ?? 0) + l.debit - l.credit);
  return [...net.entries()]
    .filter(([, n]) => n !== 0)
    .map(([account, n]) => ({ account, debit: n > 0 ? n : 0, credit: n < 0 ? -n : 0 }))
    .sort((a, b) => (a.debit > 0 ? 0 : 1) - (b.debit > 0 ? 0 : 1) || a.account.localeCompare(b.account));
}

export function isBalanced(lines: DraftLine[]): boolean {
  const d = lines.reduce((s, l) => s + l.debit, 0);
  const c = lines.reduce((s, l) => s + l.credit, 0);
  return d === c && lines.every((l) => l.debit >= 0 && l.credit >= 0 && Number.isInteger(l.debit) && Number.isInteger(l.credit));
}

const dr = (account: AccountKey, cents: number): DraftLine => ({ account, debit: cents, credit: 0 });
const cr = (account: AccountKey, cents: number): DraftLine => ({ account, debit: 0, credit: cents });

/** Swaps every line's side: what undoes a posting. */
export const reversed = (lines: DraftLine[]): DraftLine[] => lines.map((l) => ({ account: l.account, debit: l.credit, credit: l.debit }));

/** A short, stable signature of a posting, so the poster can tell when a source has changed and must be posted again. */
export function fingerprint(d: Draft | null): string {
  if (!d) return 'none';
  const body = JSON.stringify([d.date, d.branchId ?? null, tidy(d.lines).map((l) => [l.account, l.debit, l.credit]), ...(d.projectId ? [d.projectId] : [])]);
  return createHash('sha1').update(body).digest('hex');
}

/** Where money taken at a till lands. */
export function saleMethodAccount(method: string): AccountKey {
  switch (method) {
    case 'CASH':
      return 'CASH';
    case 'MPESA':
    case 'MPESA_RECEIPT':
      return 'MPESA';
    case 'CARD':
      return 'CARD_CLEARING';
    case 'ACCOUNT':
      return 'AR';
    case 'ROOM_CHARGE':
      return 'GUEST_AR';
    case 'WALLET':
      return 'CUSTOMER_DEPOSITS';
    default:
      return 'CASH';
  }
}

/** Where money paid out or received by other means lands (expenses, supplier bills, school receipts, rent). */
export function moneyAccount(method: string | null | undefined): AccountKey {
  switch (method) {
    case 'PETTY_CASH':
      return 'PETTY_CASH';
    case 'MPESA':
    case 'TUMA':
    case 'DARAJA':
      return 'MPESA';
    case 'BANK':
    case 'BANK_TRANSFER':
    case 'CHEQUE':
    case 'CARD':
      return 'BANK';
    default:
      return 'CASH';
  }
}

/** The VAT in a sale's total: the lines' tax, scaled down by any discount taken off the tax-inclusive total. */
export function saleTaxCents(totalCents: number, lines: { netCents: number; taxCents: number }[]): number {
  const gross = lines.reduce((t, l) => t + l.netCents + l.taxCents, 0);
  const lineTax = lines.reduce((t, l) => t + l.taxCents, 0);
  return gross > 0 ? Math.min(totalCents, Math.round((lineTax * totalCents) / gross)) : 0;
}

/** A sale line in cents; `kind` marks a service line, done now or to be fitted later (absent: goods). */
export type SaleLineCents = { netCents: number; taxCents: number; kind?: 'service' | 'later' };

/**
 * The sale's income before VAT (after any discount), split between goods, services done at the sale and services still to be done,
 * in proportion to each line's price. Goods take the rounding, so the three always add up to the total less the VAT.
 */
export function saleIncomeSplit(totalCents: number, lines: SaleLineCents[]) {
  const income = totalCents - saleTaxCents(totalCents, lines);
  const all = lines.reduce((t, l) => t + l.netCents, 0);
  const part = (kind: 'service' | 'later') => (all > 0 ? Math.round((income * lines.filter((l) => l.kind === kind).reduce((t, l) => t + l.netCents, 0)) / all) : 0);
  const service = part('service');
  const later = part('later');
  return { goods: income - service - later, service, later };
}

/** Installation work sold earlier is done (or called off): what was held for it becomes service income. */
export function installationDraft(i: { date: string; branchId?: string | null; reference: string; amountCents: number; cancelled: boolean }): Draft {
  return {
    date: i.date,
    branchId: i.branchId,
    memo: `${i.cancelled ? 'Installation cancelled' : 'Installation done'} (sale ${i.reference})`,
    lines: tidy([dr('SERVICE_UNEARNED', i.amountCents), cr('SERVICE_INCOME', i.amountCents)]),
  };
}

/**
 * A completed sale: the money (or debt) by how it was paid, against sales and the VAT in it, and the cost of what was sold out of stock.
 * Discounts come off the tax-inclusive total, so the VAT is scaled down with them. A hotel stay's settlement sale was already paid
 * into the guest's account as the guest paid (folio payments), so all of its payments are taken from the guest's account instead.
 */
export function saleDraft(s: {
  date: string;
  branchId?: string | null;
  reference: string;
  totalCents: number;
  /** Each line before the sale's discount: its price before tax and its tax. */
  lines: SaleLineCents[];
  payments: { method: string; amountCents: number }[];
  costCents: number;
  settlement?: boolean;
}): Draft {
  const tax = saleTaxCents(s.totalCents, s.lines);
  const paid = s.payments.reduce((t, p) => t + p.amountCents, 0);
  const lines: DraftLine[] = s.payments.map((p) => dr(s.settlement ? 'GUEST_AR' : saleMethodAccount(p.method), p.amountCents));
  // payments always equal the total; if they ever do not, the difference is kept visible as money still owed
  if (paid !== s.totalCents) lines.push(paid < s.totalCents ? dr('AR', s.totalCents - paid) : cr('AR', paid - s.totalCents));
  const { goods, service, later } = saleIncomeSplit(s.totalCents, s.lines);
  lines.push(cr('SALES', goods), cr('SERVICE_INCOME', service), cr('SERVICE_UNEARNED', later), cr('VAT_OUTPUT', tax));
  if (s.costCents > 0) lines.push(dr('COGS', s.costCents), cr('INVENTORY', s.costCents));
  return { date: s.date, branchId: s.branchId, memo: `Sale ${s.reference}`, lines: tidy(lines) };
}

/**
 * Money given back on a sale. The VAT share comes back off the VAT owed; the rest is a refund against sales. It is paid back the way
 * most of the sale was paid (for a school's invoice, a credit note: it comes off what the school owes).
 */
export function refundDraft(r: {
  date: string;
  branchId?: string | null;
  reference: string;
  amountCents: number;
  saleTotalCents: number;
  saleTaxCents: number;
  mainMethod: string;
  settlement?: boolean;
}): Draft {
  const tax = r.saleTotalCents > 0 ? Math.min(r.amountCents, Math.round((r.saleTaxCents * r.amountCents) / r.saleTotalCents)) : 0;
  const back = r.settlement ? 'GUEST_AR' : saleMethodAccount(r.mainMethod);
  return {
    date: r.date,
    branchId: r.branchId,
    memo: `Refund on sale ${r.reference}`,
    lines: tidy([dr('SALES_RETURNS', r.amountCents - tax), dr('VAT_OUTPUT', tax), cr(back, r.amountCents)]),
  };
}

/** The VAT included (taxCents) is claimable from KRA, so only the rest is a cost. */
export function expenseDraft(e: { date: string; branchId?: string | null; category: string; label: string; amountCents: number; taxCents?: number; paidWith: string | null }): Draft {
  const tax = e.taxCents ?? 0;
  return {
    date: e.date,
    branchId: e.branchId,
    memo: `Expense: ${e.label}`,
    lines: tidy([dr(expenseAccount(e.category), e.amountCents - tax), dr('VAT_INPUT', tax), cr(moneyAccount(e.paidWith), e.amountCents)]),
  };
}

/** A supplier's bill for stock: the stock comes in, and the business owes the supplier. */
export function billDraft(b: { date: string; reference: string; supplier: string; totalCents: number; taxCents?: number; receivedCents?: number }): Draft {
  const tax = b.taxCents ?? 0;
  // A bill for a delivery already booked as received clears "not yet billed" instead of adding the stock again; a price
  // difference between the delivery and the bill goes to the stock.
  const received = b.receivedCents ?? 0;
  return {
    date: b.date,
    memo: `Bill ${b.reference} from ${b.supplier}`,
    lines: tidy([dr('GRNI', received), dr('INVENTORY', b.totalCents - tax - received), dr('VAT_INPUT', tax), cr('AP', b.totalCents)]),
  };
}

/** Goods received on a delivery note: the stock comes in, owed to the supplier until their bill is entered. */
export function stockReceiptDraft(r: { date: string; branchId?: string | null; reference: string; valueCents: number }): Draft {
  return { date: r.date, branchId: r.branchId ?? null, memo: `Goods received ${r.reference}`, lines: tidy([dr('INVENTORY', r.valueCents), cr('GRNI', r.valueCents)]) };
}

/**
 * The stock in the books brought to what is on the shelves (quantity x cost). The first time, the stock already there is the
 * owner's capital; after that, a difference is stock gained or lost other than by buying and selling (own produce, goods
 * returned to the shelf, corrections, a new cost).
 */
export function stockValueDraft(s: { date: string; diffCents: number; opening: boolean }): Draft {
  const other: AccountKey = s.opening ? 'CAPITAL' : 'STOCK_ADJUST';
  return {
    date: s.date,
    memo: s.opening ? 'Stock on the shelves when stock was first counted in the books' : 'Stock brought up to what is on the shelves',
    lines: tidy([dr('INVENTORY', s.diffCents), cr(other, s.diffCents)]),
  };
}

/** A credit from a supplier against a bill (goods sent back, a price corrected): less owed, less stock. */
/** A credit takes back its share of the bill's VAT (taxCents of totalCents). */
export function billCreditDraft(b: { date: string; reference: string; supplier: string; amountCents: number; taxCents?: number; totalCents?: number }): Draft {
  const tax = b.taxCents && b.totalCents ? Math.round((b.amountCents * b.taxCents) / b.totalCents) : 0;
  return { date: b.date, memo: `Credit on bill ${b.reference} from ${b.supplier}`, lines: tidy([dr('AP', b.amountCents), cr('INVENTORY', b.amountCents - tax), cr('VAT_INPUT', tax)]) };
}

export function billPaymentDraft(b: { date: string; reference: string; supplier: string; amountCents: number; method: string }): Draft {
  return { date: b.date, memo: `Paid ${b.supplier} (bill ${b.reference})`, lines: tidy([dr('AP', b.amountCents), cr(moneyAccount(b.method), b.amountCents)]) };
}

/**
 * A payroll run paid: the full pay is the cost; what was deducted is owed to KRA, NSSF, SHIF and the housing levy until it is sent;
 * what staff took home left the account payroll is paid from.
 */
export function payrollDraft(p: {
  date: string;
  period: string;
  grossCents: number;
  payeCents: number;
  nssfCents: number;
  shifCents: number;
  housingCents: number;
  netCents: number;
  paidFrom: string;
}): Draft {
  const deductions = p.payeCents + p.nssfCents + p.shifCents + p.housingCents;
  // any deduction the payslip does not name (a loan, an advance) stays with the money paid out, so the entry always balances
  const out = p.grossCents - deductions;
  return {
    date: p.date,
    memo: `Payroll ${p.period}`,
    lines: tidy([
      dr('SALARIES', p.grossCents),
      cr('PAYE', p.payeCents),
      cr('NSSF', p.nssfCents),
      cr('SHIF', p.shifCents),
      cr('HOUSING_LEVY', p.housingCents),
      cr(moneyAccount(p.paidFrom), out),
    ]),
  };
}

/** Money from a school against what it owes; tax it withheld is not money but a credit with KRA. */
export function schoolReceiptDraft(r: { date: string; reference: string; school: string; amountCents: number; method: string }): Draft {
  const into: AccountKey = r.method === 'WITHHOLDING_TAX' ? 'WHT_RECEIVABLE' : moneyAccount(r.method);
  return { date: r.date, memo: `Receipt ${r.reference} from ${r.school}`, lines: tidy([dr(into, r.amountCents), cr('AR', r.amountCents)]) };
}

/** A school's debt from before the business used Zaroda: owed to us, but not a sale made now. */
export function openingReceivableDraft(o: { date: string; reference: string; party: string; amountCents: number }): Draft {
  return { date: o.date, memo: `Opening balance ${o.reference} owed by ${o.party}`, lines: tidy([dr('AR', o.amountCents), cr('OPENING_BALANCE', o.amountCents)]) };
}

/** A fee charged to a school for a cheque that bounced: owed by the school, and other income (not a sale). */
export function schoolChargeDraft(c: { date: string; reference: string; school: string; amountCents: number }): Draft {
  return { date: c.date, memo: `Bounced cheque fee ${c.reference} charged to ${c.school}`, lines: tidy([dr('AR', c.amountCents), cr('OTHER_INCOME', c.amountCents)]) };
}

/** What the business owed a supplier from before it used Zaroda: owed, but not stock bought now. */
export function openingPayableDraft(o: { date: string; reference: string; party: string; amountCents: number }): Draft {
  return { date: o.date, memo: `Opening balance ${o.reference} owed to ${o.party}`, lines: tidy([dr('OPENING_BALANCE', o.amountCents), cr('AP', o.amountCents)]) };
}

/** A debt written off: it no longer counts as owed, and is a cost. */
export function writeOffDraft(w: { date: string; reference: string; amountCents: number }): Draft {
  return { date: w.date, memo: `Bad debt written off (${w.reference})`, lines: tidy([dr('BAD_DEBTS', w.amountCents), cr('AR', w.amountCents)]) };
}

/** A change in what is set aside for debts that may not be paid: a rise is a cost, a fall gives it back. */
export function provisionDraft(p: { date: string; changeCents: number }): Draft {
  const c = p.changeCents;
  return {
    date: p.date,
    memo: 'Change in the amount set aside for bad debts',
    lines: tidy(c >= 0 ? [dr('BAD_DEBTS', c), cr('BAD_DEBT_ALLOWANCE', c)] : [dr('BAD_DEBT_ALLOWANCE', -c), cr('BAD_DEBTS', -c)]),
  };
}

/** Rent, a deposit or another charge put on a tenant's account. A deposit is held for the tenant, not income. */
export function rentInvoiceDraft(r: { date: string; kind: string; reference: string; amountCents: number }): Draft {
  const to: AccountKey = r.kind === 'RENT' ? 'RENT_INCOME' : r.kind === 'DEPOSIT' ? 'TENANT_DEPOSITS' : 'RENT_OTHER_INCOME';
  return { date: r.date, memo: `${r.kind === 'RENT' ? 'Rent' : r.kind === 'DEPOSIT' ? 'Deposit' : 'Charge'}: ${r.reference}`, lines: tidy([dr('RENT_AR', r.amountCents), cr(to, r.amountCents)]) };
}

export function rentPaymentDraft(r: { date: string; reference: string; amountCents: number; method: string }): Draft {
  return { date: r.date, memo: `Rent payment ${r.reference}`, lines: tidy([dr(moneyAccount(r.method), r.amountCents), cr('RENT_AR', r.amountCents)]) };
}

/** Stock thrown away or lost, at what it cost. */
export function wasteDraft(w: { date: string; branchId?: string | null; label: string; costCents: number }): Draft {
  return { date: w.date, branchId: w.branchId, memo: `Waste: ${w.label}`, lines: tidy([dr('WASTE', w.costCents), cr('INVENTORY', w.costCents)]) };
}

/** A layaway instalment: the money is the customer's until the goods are collected. */
export function layawayPaymentDraft(l: { date: string; branchId?: string | null; reference: string; amountCents: number; method: string }): Draft {
  return { date: l.date, branchId: l.branchId, memo: `Lipa polepole payment (${l.reference})`, lines: tidy([dr(saleMethodAccount(l.method), l.amountCents), cr('CUSTOMER_DEPOSITS', l.amountCents)]) };
}

/** A layaway collected: the deposits become a sale, and the goods leave stock. */
export function layawayCompleteDraft(l: { date: string; branchId?: string | null; reference: string; totalCents: number; taxCents: number; costCents: number }): Draft {
  const tax = Math.min(l.taxCents, l.totalCents);
  const lines = [dr('CUSTOMER_DEPOSITS', l.totalCents), cr('SALES', l.totalCents - tax), cr('VAT_OUTPUT', tax)];
  if (l.costCents > 0) lines.push(dr('COGS', l.costCents), cr('INVENTORY', l.costCents));
  return { date: l.date, branchId: l.branchId, memo: `Lipa polepole collected (${l.reference})`, lines: tidy(lines) };
}

/** A hotel guest paying (or being paid back) at the desk, before the stay is settled. */
export function folioMoneyDraft(f: { date: string; reference: string; amountCents: number; method: string; refund: boolean }): Draft {
  const money = saleMethodAccount(f.method);
  const lines = f.refund ? [dr('GUEST_AR', f.amountCents), cr(money, f.amountCents)] : [dr(money, f.amountCents), cr('GUEST_AR', f.amountCents)];
  return { date: f.date, memo: `${f.refund ? 'Refund to' : 'Payment from'} hotel guest (${f.reference})`, lines: tidy(lines) };
}

/** A cancelled or no-show booking where the hotel kept a fee out of what the guest paid: that part is now the hotel's income. */
export function cancelFeeDraft(c: { date: string; reference: string; feeCents: number }): Draft {
  return { date: c.date, memo: `Cancellation fee kept (${c.reference})`, lines: tidy([dr('GUEST_AR', c.feeCents), cr('OTHER_INCOME', c.feeCents)]) };
}

/**
 * A tip and service charge paid on top of a restaurant bill (they are not in the sale's total). The money came in the way the bill
 * was mostly paid; the tip is held for the staff until it is handed over, the service charge is the restaurant's income.
 */
export function tipDraft(t: { date: string; branchId?: string | null; reference: string; tipCents: number; serviceCents: number; mainMethod: string }): Draft {
  return {
    date: t.date,
    branchId: t.branchId,
    memo: `Tip and service charge on sale ${t.reference}`,
    lines: tidy([dr(saleMethodAccount(t.mainMethod), t.tipCents + t.serviceCents), cr('TIPS_PAYABLE', t.tipCents), cr('SERVICE_CHARGE', t.serviceCents)]),
  };
}

/** A completed stock count: what was missing comes out of stock as a cost; what was found over goes back in and reduces it. */
export function stockCountDraft(s: { date: string; branchId?: string | null; reference: string; shortCents: number; overCents: number }): Draft {
  return {
    date: s.date,
    branchId: s.branchId,
    memo: `Stock count ${s.reference}`,
    lines: tidy([dr('STOCK_COUNT', s.shortCents), cr('INVENTORY', s.shortCents), dr('INVENTORY', s.overCents), cr('STOCK_COUNT', s.overCents)]),
  };
}

/** A lease ended: the deposit the tenant paid is no longer held; what was handed back left the money account, the rest was kept. */
export function leaseEndDraft(l: { date: string; reference: string; paidCents: number; refundedCents: number; method: string | null }): Draft {
  const refunded = Math.min(l.refundedCents, l.paidCents);
  return {
    date: l.date,
    memo: `Lease ended: deposit (${l.reference})`,
    lines: tidy([dr('TENANT_DEPOSITS', l.paidCents), cr(moneyAccount(l.method), refunded), cr('DEPOSITS_KEPT', l.paidCents - refunded)]),
  };
}

/** The business paid ZARODA its subscription. */
export function zarodaSubscriptionDraft(z: { date: string; amountCents: number; method: string | null }): Draft {
  return { date: z.date, memo: 'ZARODA subscription', lines: tidy([dr('ZARODA_FEES', z.amountCents), cr(moneyAccount(z.method), z.amountCents)]) };
}

/**
 * An invoice from ZARODA. A commission or plan fee is the business's cost. Shopper convenience fees are not: the shoppers paid them
 * on top of their orders (that money is not in the sales), and the shop only passes them on.
 */
export function zarodaInvoiceDraft(z: { date: string; reference: string; amountCents: number; passOn: boolean; label: string }): Draft {
  return {
    date: z.date,
    memo: `ZARODA invoice ${z.reference}: ${z.label}`,
    lines: tidy([dr(z.passOn ? 'MPESA' : 'ZARODA_FEES', z.amountCents), cr('AP_ZARODA', z.amountCents)]),
  };
}

export function zarodaPaymentDraft(z: { date: string; reference: string; amountCents: number; method: string | null }): Draft {
  return { date: z.date, memo: `Paid ZARODA invoice ${z.reference}`, lines: tidy([dr('AP_ZARODA', z.amountCents), cr(moneyAccount(z.method ?? 'MPESA'), z.amountCents)]) };
}

/** A house advert paid to ZARODA by M-Pesa. */
export function zarodaAdvertDraft(z: { date: string; reference: string; amountCents: number }): Draft {
  return { date: z.date, memo: `House advert fee (${z.reference})`, lines: tidy([dr('ZARODA_FEES', z.amountCents), cr('MPESA', z.amountCents)]) };
}

/** What a business can pay off with "Pay what you owe", and what each is called. */
export const PAYABLE_ACCOUNTS: Record<string, string> = {
  VAT_OUTPUT: 'VAT to KRA',
  PAYE: 'PAYE to KRA',
  NSSF: 'NSSF',
  SHIF: 'SHIF',
  HOUSING_LEVY: 'Housing levy',
  TIPS_PAYABLE: 'Tips handed to staff',
};

/** Paying off something owed (VAT, PAYE, tips to staff...) from cash, M-Pesa or the bank. */
/** Paying VAT also uses up the claimable input VAT (offsetCents): it comes off the VAT owed along with the payment. */
export function payOffDraft(p: { date: string; account: string; amountCents: number; paidFrom: string; reference?: string | null; offsetCents?: number }): Draft {
  const label = PAYABLE_ACCOUNTS[p.account] ?? p.account;
  const offset = p.offsetCents ?? 0;
  return {
    date: p.date,
    memo: `Paid: ${label}${p.reference ? ` (${p.reference})` : ''}`,
    lines: tidy([dr(p.account as AccountKey, p.amountCents + offset), cr('VAT_INPUT', offset), cr(moneyAccount(p.paidFrom), p.amountCents)]),
  };
}

/** A manual journal's problem, or null: at least two lines, each one side only, and balanced. */
export function manualProblem(lines: { debit: number; credit: number }[]): string | null {
  if (lines.length < 2) return 'A journal needs at least two lines.';
  for (const l of lines) {
    if (l.debit < 0 || l.credit < 0) return 'Amounts cannot be negative.';
    if (l.debit > 0 && l.credit > 0) return 'Each line is either a debit or a credit, not both.';
    if (l.debit === 0 && l.credit === 0) return 'A line has no amount.';
  }
  const d = lines.reduce((s, l) => s + l.debit, 0);
  const c = lines.reduce((s, l) => s + l.credit, 0);
  if (d !== c) return `Debits (${(d / 100).toFixed(2)}) and credits (${(c / 100).toFixed(2)}) must be equal.`;
  return null;
}

/** The day after a date (YYYY-MM-DD). */
export function nextDay(day: string): string {
  const t = new Date(`${day}T00:00:00.000Z`).getTime() + 86_400_000;
  return new Date(t).toISOString().slice(0, 10);
}

/** The date a posting is entered on: its own day, or the first open day after the books were closed. */
export const postingDate = (day: string, lockDate: string | null): string => (lockDate && day <= lockDate ? nextDay(lockDate) : day);

/** Finished pieces handed in by a tailor: their pay becomes part of the stock's value, and is owed to the tailor until paid. */
export function tailorWorkDraft(w: { date: string; branchId?: string | null; label: string; amountCents: number }): Draft {
  return { date: w.date, branchId: w.branchId, memo: `Tailoring: ${w.label}`, lines: tidy([dr('INVENTORY', w.amountCents), cr('TAILORS_PAYABLE', w.amountCents)]) };
}

/** Money paid to a tailor. */
export function tailorPaymentDraft(p: { date: string; tailor: string; amountCents: number; method: string }): Draft {
  return { date: p.date, memo: `Paid ${p.tailor} (tailoring)`, lines: tidy([dr('TAILORS_PAYABLE', p.amountCents), cr(moneyAccount(p.method), p.amountCents)]) };
}

/** Money put into a petty cash box from the till, M-Pesa or the bank: it only moves, nothing is spent. */
export function pettyTopUpDraft(t: { date: string; branchId?: string | null; box: string; amountCents: number; from: string | null }): Draft {
  return { date: t.date, branchId: t.branchId, memo: `Petty cash top-up: ${t.box}`, lines: tidy([dr('PETTY_CASH', t.amountCents), cr(moneyAccount(t.from), t.amountCents)]) };
}

/** A petty cash count: a shortage is a cost, a surplus other income. */
export function pettyCountDraft(c: { date: string; branchId?: string | null; box: string; differenceCents: number }): Draft {
  const d = c.differenceCents;
  const memo = `Petty cash count: ${c.box} ${d < 0 ? "short" : "over"}`;
  return d < 0
    ? { date: c.date, branchId: c.branchId, memo, lines: tidy([dr('EXP_OTHER', -d), cr('PETTY_CASH', -d)]) }
    : { date: c.date, branchId: c.branchId, memo, lines: tidy([dr('PETTY_CASH', d), cr('OTHER_INCOME', d)]) };
}
