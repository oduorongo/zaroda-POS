import { normalizeKenyanPhone } from '../../online-orders/online-orders.util';
import { schoolNameKey } from '../../school-supplier/school-name.util';

/** Past records brought in when a business starts on Zaroda: who owed it money, and whom it owed, on the day it started. */

export type Row = Record<string, string | undefined>;
export interface RowError {
  row: number;
  field: string;
  message: string;
}

export const MAX_OPENING_ROWS = 2000;
/** Spreadsheet row numbers: the header is row 1. */
const rowNo = (i: number) => i + 2;
const text = (v: string | undefined) => (v ?? '').trim();

/** "12,500.50", "KES 3,000" -> cents; null when it is not a number. */
export function parseAmountCents(raw: string | undefined): number | null {
  const s = text(raw).replace(/^(kes|ksh|kshs)\.?\s*/i, '').replace(/[,\s]/g, '');
  if (!/^-?\d+(\.\d{1,2})?$/.test(s)) return null;
  return Math.round(Number(s) * 100);
}

/** "2026-03-01" or the Kenyan "1/3/2026" -> "2026-03-01"; null when it is not a real date. */
export function parseDay(raw: string | undefined): string | null {
  const s = text(raw);
  let y: number, m: number, d: number;
  let match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  if (match) [y, m, d] = [+match[1], +match[2], +match[3]];
  else if ((match = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s))) [d, m, y] = [+match[1], +match[2], +match[3]];
  else return null;
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  return date.toISOString().slice(0, 10);
}

/** "Uriri Books Limited" and "URIRI BOOKS LTD." are the same supplier. */
export function supplierNameKey(name: string): string {
  const short: Record<string, string> = { limited: 'ltd', company: 'co', enterprises: 'ent', enterprise: 'ent' };
  return name
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/['’`.]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .map((w) => short[w] ?? w)
    .filter((w) => w && w !== 'the')
    .join(' ');
}

interface Common {
  amountCents: number;
  date: string;
  dueDate: string | null;
  reference: string | null;
}

/** The checks every row shares: an amount owed, and dates no later than the day the balances are taken. */
function checkCommon(r: Row, i: number, asOf: string, errors: RowError[], numberField: string, dateField: string): Common | null {
  const row = rowNo(i);
  const before = errors.length;
  const amountCents = parseAmountCents(r.amount);
  if (amountCents === null) errors.push({ row, field: 'amount', message: 'Enter the amount still owed, e.g. 12,500' });
  else if (amountCents <= 0) errors.push({ row, field: 'amount', message: 'The amount still owed must be more than 0. Leave out anything fully paid.' });
  let date = asOf;
  if (text(r[dateField])) {
    const d = parseDay(r[dateField]);
    if (!d) errors.push({ row, field: dateField, message: 'Write the date as 31/12/2026 or 2026-12-31' });
    else if (d > asOf) errors.push({ row, field: dateField, message: `This is after ${asOf}, the day the balances are taken. Enter it in Zaroda as usual instead.` });
    else date = d;
  }
  let dueDate: string | null = null;
  if (text(r.due_date)) {
    dueDate = parseDay(r.due_date);
    if (!dueDate) errors.push({ row, field: 'due_date', message: 'Write the date as 31/12/2026 or 2026-12-31' });
    else if (dueDate < date) errors.push({ row, field: 'due_date', message: 'The due date cannot be before the invoice date' });
  }
  const reference = text(r[numberField]).slice(0, 40) || null;
  return errors.length > before ? null : { amountCents: amountCents!, date, dueDate, reference };
}

export interface ReceivableItem {
  row: number;
  schoolKey: string;
  schoolId: string | null;
  schoolName: string;
  reference: string | null;
  issueDate: string;
  dueDate: string | null;
  amountCents: number;
}
export interface NewSchool {
  key: string;
  name: string;
  phone: string;
  contactName: string | null;
  email: string | null;
  county: string | null;
}

/**
 * Schools that owed the business money: columns school, phone, contact, email, county, invoice_number, invoice_date, due_date,
 * amount. A school already on the books (however its name is spelled) gets the balance; any other is added once, and needs a
 * phone number nobody else uses.
 */
export function checkReceivableRows(rows: Row[], existing: { id: string; name: string; phone: string }[], asOf: string) {
  const errors: RowError[] = [];
  const items: ReceivableItem[] = [];
  const byKey = new Map(existing.map((s) => [schoolNameKey(s.name), s]));
  const byPhone = new Map(existing.map((s) => [s.phone, s]));
  const fresh = new Map<string, NewSchool>();
  const freshPhones = new Map<string, string>();
  const references = new Set<string>();

  rows.forEach((r, i) => {
    const row = rowNo(i);
    const name = text(r.school);
    if (name.length < 2) return errors.push({ row, field: 'school', message: "Enter the school's name" });
    const key = schoolNameKey(name);
    const known = byKey.get(key);
    let school: { id: string | null; name: string } | null = known ? { id: known.id, name: known.name } : null;
    if (!known) {
      const phone = text(r.phone) ? normalizeKenyanPhone(text(r.phone)) : null;
      const already = fresh.get(key);
      if (text(r.phone) && !phone) errors.push({ row, field: 'phone', message: 'Enter a valid Kenyan mobile number, e.g. 0712 345 678' });
      else if (already) {
        if (phone && phone !== already.phone) errors.push({ row, field: 'phone', message: `${already.name} has the number ${already.phone} on an earlier row` });
        else school = { id: null, name: already.name };
      } else if (!phone) errors.push({ row, field: 'phone', message: `${name} is a new school: enter the contact person's phone number. It is how they sign in.` });
      else if (byPhone.has(phone)) errors.push({ row, field: 'phone', message: `That number is already ${byPhone.get(phone)!.name}'s. If it is the same school, use that name.` });
      else if (freshPhones.has(phone)) errors.push({ row, field: 'phone', message: `That number is already given to ${freshPhones.get(phone)} on an earlier row` });
      else {
        const s: NewSchool = {
          key,
          name: name.slice(0, 120),
          phone,
          contactName: text(r.contact).slice(0, 100) || null,
          email: text(r.email).toLowerCase().slice(0, 200) || null,
          county: text(r.county).slice(0, 40) || null,
        };
        fresh.set(key, s);
        freshPhones.set(phone, s.name);
        school = { id: null, name: s.name };
      }
    }
    const c = checkCommon(r, i, asOf, errors, 'invoice_number', 'invoice_date');
    if (c?.reference) {
      if (references.has(c.reference)) {
        errors.push({ row, field: 'invoice_number', message: `Invoice ${c.reference} is already on an earlier row` });
        return;
      }
      references.add(c.reference);
    }
    if (!c || !school) return;
    items.push({ row, schoolKey: key, schoolId: school.id, schoolName: school.name, reference: c.reference, issueDate: c.date, dueDate: c.dueDate, amountCents: c.amountCents });
  });
  return { errors, items, newSchools: [...fresh.values()] };
}

export interface PayableItem {
  row: number;
  supplierKey: string;
  supplierId: string | null;
  supplierName: string;
  reference: string;
  /** No bill number was given: one was made up, and may be moved past numbers already used. */
  numbered: boolean;
  billDate: string;
  dueDate: string | null;
  amountCents: number;
}

/** Suppliers the business owed: columns supplier, phone, bill_number, bill_date, due_date, amount. */
export function checkPayableRows(rows: Row[], existing: { id: string; name: string }[], asOf: string) {
  const errors: RowError[] = [];
  const items: PayableItem[] = [];
  const byKey = new Map(existing.map((s) => [supplierNameKey(s.name), s]));
  const fresh = new Map<string, { key: string; name: string; phone: string | null }>();
  const used = new Set<string>();
  const counter = new Map<string, number>();

  rows.forEach((r, i) => {
    const row = rowNo(i);
    const name = text(r.supplier);
    if (name.length < 2) return errors.push({ row, field: 'supplier', message: "Enter the supplier's name" });
    const key = supplierNameKey(name);
    const known = byKey.get(key);
    const phone = text(r.phone) ? normalizeKenyanPhone(text(r.phone)) : null;
    if (!known && !fresh.has(key)) {
      if (text(r.phone) && !phone) return errors.push({ row, field: 'phone', message: 'Enter a valid Kenyan mobile number, or leave it empty' });
      fresh.set(key, { key, name: name.slice(0, 120), phone });
    }
    const supplierName = known?.name ?? fresh.get(key)!.name;
    const c = checkCommon(r, i, asOf, errors, 'bill_number', 'bill_date');
    if (!c) return;
    let reference = c.reference;
    if (reference && used.has(`${key}|${reference}`)) {
      errors.push({ row, field: 'bill_number', message: `${supplierName} bill ${reference} is already on an earlier row` });
      return;
    }
    if (!reference) {
      let n = counter.get(key) ?? 0;
      do reference = `OPENING-${++n}`;
      while (used.has(`${key}|${reference}`));
      counter.set(key, n);
    }
    used.add(`${key}|${reference}`);
    items.push({ row, supplierKey: key, supplierId: known?.id ?? null, supplierName, reference, numbered: !c.reference, billDate: c.date, dueDate: c.dueDate, amountCents: c.amountCents });
  });
  return { errors, items, newSuppliers: [...fresh.values()] };
}

/** The browser sends cells as it read them; numbers and blanks become text, and the apostrophe a safe CSV puts before "=" or "-" comes off. */
export const asRows = (rows: Record<string, unknown>[]): Row[] =>
  rows.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k.trim().toLowerCase(), v === null || v === undefined ? undefined : String(v).replace(/^'(?=[=+\-@])/, '')])));

export function asOfProblem(asOf: string, today: string): string | null {
  if (!parseDay(asOf)) return 'Choose the date the balances are taken';
  if (asOf > today) return 'The balances cannot be taken on a day still to come';
  return null;
}
