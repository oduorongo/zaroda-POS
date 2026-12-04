import { createHash } from 'crypto';

// Sending a day of a business's books to QuickBooks Online as one journal entry. Pure functions, so every rule is tested
// without Intuit or a database.

export interface QboAccount {
  id: string;
  name: string;
  type: string;
  subType?: string | null;
}
export type AccountMap = Record<string, QboAccount>;

export interface ZarodaAccount {
  id: string;
  code: string;
  name: string;
  type: string;
  systemKey: string | null;
}

/** One Zaroda account's movement on a day, in cents (debit positive). */
export interface DayLine {
  accountId: string;
  netCents: number;
}

/** Each account's debits less credits for the day; accounts that come to nothing are left out. */
export function netLines(
  rows: { accountId: string; debitCents: number; creditCents: number }[],
): DayLine[] {
  const net = new Map<string, number>();
  for (const r of rows)
    net.set(
      r.accountId,
      (net.get(r.accountId) ?? 0) + r.debitCents - r.creditCents,
    );
  return Array.from(net, ([accountId, netCents]) => ({ accountId, netCents }))
    .filter((l) => l.netCents !== 0)
    .sort((a, b) => a.accountId.localeCompare(b.accountId));
}

/** What a day's lines are, so a day already sent is only sent again when its books changed. */
export function fingerprint(lines: DayLine[], map: AccountMap): string {
  const text = lines
    .map((l) => `${l.accountId}:${map[l.accountId]?.id ?? '-'}:${l.netCents}`)
    .join('|');
  return createHash('sha256').update(text).digest('hex');
}

const AR = 'Accounts Receivable';
const AP = 'Accounts Payable';

/**
 * The QuickBooks journal entry for a day, or the Zaroda accounts that still need a QuickBooks account. A line on a debtors or
 * creditors account carries the customer or vendor QuickBooks requires there.
 */
export function buildJournal(
  day: string,
  lines: DayLine[],
  map: AccountMap,
  names: Map<string, string>,
  entities: { customerRef?: string | null; vendorRef?: string | null } = {},
): {
  missing: string[];
  totalCents: number;
  body: Record<string, unknown> | null;
} {
  const missing = lines
    .filter((l) => !map[l.accountId])
    .map((l) => names.get(l.accountId) ?? l.accountId);
  const debit = lines
    .filter((l) => l.netCents > 0)
    .reduce((s, l) => s + l.netCents, 0);
  const credit = lines
    .filter((l) => l.netCents < 0)
    .reduce((s, l) => s - l.netCents, 0);
  if (debit !== credit)
    throw new Error(
      `The books for ${day} do not balance (debits ${debit}, credits ${credit} cents)`,
    );
  if (missing.length || lines.length === 0)
    return { missing, totalCents: debit, body: null };

  const Line = lines.map((l) => {
    const account = map[l.accountId];
    const entity =
      account.type === AR && entities.customerRef
        ? {
            Entity: {
              Type: 'Customer',
              EntityRef: { value: entities.customerRef },
            },
          }
        : account.type === AP && entities.vendorRef
          ? {
              Entity: {
                Type: 'Vendor',
                EntityRef: { value: entities.vendorRef },
              },
            }
          : {};
    return {
      Amount: amount(Math.abs(l.netCents)),
      DetailType: 'JournalEntryLineDetail',
      Description: (names.get(l.accountId) ?? '').slice(0, 4000),
      JournalEntryLineDetail: {
        PostingType: l.netCents > 0 ? 'Debit' : 'Credit',
        AccountRef: { value: account.id },
        ...entity,
      },
    };
  });
  return {
    missing,
    totalCents: debit,
    body: {
      TxnDate: day,
      DocNumber: `ZR-${day.replace(/-/g, '')}`,
      PrivateNote: `Zaroda POS: the books for ${day}`,
      Line,
    },
  };
}

/** Cents as the decimal QuickBooks reads (it only takes amounts as numbers). */
export const amount = (cents: number) => Number((cents / 100).toFixed(2));

/** Whether the lines need a QuickBooks customer or vendor. */
export function needsEntities(lines: DayLine[], map: AccountMap) {
  const types = new Set(lines.map((l) => map[l.accountId]?.type));
  return { customer: types.has(AR), vendor: types.has(AP) };
}

const HINTS: Record<string, (a: QboAccount) => boolean> = {
  CASH: (a) => /cash/i.test(a.name) && /bank|other current asset/i.test(a.type),
  MPESA: (a) => /m-?pesa/i.test(a.name),
  BANK: (a) => a.type === 'Bank' && !/cash|m-?pesa/i.test(a.name),
  AR: (a) => a.type === AR,
  AP: (a) => a.type === AP,
  INVENTORY: (a) =>
    a.subType === 'Inventory' || /inventory|stock/i.test(a.name),
  VAT_OUTPUT: (a) => /vat|tax/i.test(a.name) && /liabilit/i.test(a.type),
  VAT_INPUT: (a) => /vat|tax/i.test(a.name) && /asset/i.test(a.type),
  SALES: (a) => a.type === 'Income' && /sales/i.test(a.name),
  COGS: (a) => a.type === 'Cost of Goods Sold',
  SALARIES: (a) => /salar|wage|payroll/i.test(a.name) && a.type === 'Expense',
  CAPITAL: (a) => a.type === 'Equity' && /capital|owner/i.test(a.name),
  OPENING_BALANCE: (a) => a.type === 'Equity' && /opening/i.test(a.name),
};

const FAMILY: Record<string, RegExp> = {
  ASSET: /asset|bank|receivable/i,
  LIABILITY: /liabilit|payable|credit card/i,
  EQUITY: /equity/i,
  INCOME: /income/i,
  EXPENSE: /expense|cost of goods/i,
};

/** A first guess for unmatched Zaroda accounts: the same name, else a known match for a system account. The owner checks it. */
export function suggestMap(
  zaroda: ZarodaAccount[],
  qbo: QboAccount[],
  current: AccountMap = {},
): AccountMap {
  const out: AccountMap = { ...current };
  for (const z of zaroda) {
    if (out[z.id]) continue;
    const family = qbo.filter((a) => FAMILY[z.type]?.test(a.type));
    const hit =
      family.find((a) => a.name.toLowerCase() === z.name.toLowerCase()) ??
      (z.systemKey && HINTS[z.systemKey]
        ? family.find(HINTS[z.systemKey])
        : undefined);
    if (hit) out[z.id] = hit;
  }
  return out;
}

/** Whether a QuickBooks account can stand for a Zaroda account of this type. */
export const sameFamily = (zarodaType: string, qboType: string) =>
  FAMILY[zarodaType]?.test(qboType) ?? false;

/** The days from start through end (YYYY-MM-DD), at most `limit`. */
export function daysBetween(
  start: string,
  end: string,
  limit: number,
): string[] {
  const out: string[] = [];
  for (
    let d = new Date(`${start}T00:00:00Z`);
    out.length < limit;
    d = new Date(d.getTime() + 86_400_000)
  ) {
    const key = d.toISOString().slice(0, 10);
    if (key > end) break;
    out.push(key);
  }
  return out;
}

/** The message in a QuickBooks error answer. */
export function faultMessage(json: unknown): string | null {
  const fault = (
    json as {
      Fault?: {
        Error?: { Message?: string; Detail?: string; code?: string }[];
      };
    }
  )?.Fault;
  const e = fault?.Error?.[0];
  return e ? [e.Message, e.Detail].filter(Boolean).join(': ') : null;
}

/** QuickBooks says the entry changed since it was read (someone edited it there): read it again and retry. */
export const isStale = (json: unknown) =>
  (json as { Fault?: { Error?: { code?: string }[] } })?.Fault?.Error?.some(
    (e) => e.code === '5010',
  ) ?? false;
