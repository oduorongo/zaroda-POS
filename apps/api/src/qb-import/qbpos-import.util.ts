import { cell, RawRow } from '../catalog/catalog-import.util';
import { normalizeKenyanPhone } from '../online-orders/online-orders.util';
import { KRA_PIN_PATTERN } from '../customers/dto/create-customer.dto';

// Turning QuickBooks Desktop Point of Sale exports (Item, Customer and Vendor lists saved as CSV) into Zaroda records.
// Column names differ between QuickBooks POS versions and between its export tool and its reports, so columns are
// matched by known names and the owner can pick any column by hand.

export type Kind = 'items' | 'customers' | 'vendors';
export type Columns = Record<string, string>;

export interface Warning {
  row: number;
  message: string;
}
export interface RowError {
  row: number;
  field: string;
  message: string;
}

const ALIASES: Record<Kind, Record<string, string[]>> = {
  items: {
    name: ['itemname', 'itemdescription', 'description', 'desc1', 'name'],
    attribute: ['attribute', 'attr'],
    size: ['size'],
    sku: [
      'itemnumber',
      'itemno',
      'itemnum',
      'itemcode',
      'alu',
      'alternatelookup',
    ],
    barcode: ['upc', 'upccode', 'barcode'],
    price: ['regularprice', 'retailprice', 'price1', 'sellingprice', 'price'],
    cost: [
      'averageunitcost',
      'avgunitcost',
      'averagecost',
      'avgcost',
      'ordercost',
      'unitcost',
      'cost',
    ],
    department: [
      'departmentname',
      'deptname',
      'department',
      'dept',
      'departmentcode',
      'deptcode',
    ],
    taxCode: ['taxcode', 'tax'],
    quantity: [
      'onhandqty',
      'qtyonhand',
      'onhand',
      'quantityonhand',
      'qty1',
      'qty',
      'quantity',
    ],
    unit: ['unitofmeasure', 'uom', 'unit'],
  },
  customers: {
    company: ['companyname', 'company', 'businessname'],
    fullName: ['customername', 'fullname', 'name'],
    firstName: ['firstname', 'first'],
    lastName: ['lastname', 'last', 'surname'],
    phone: [
      'phone',
      'phone1',
      'phonenumber',
      'mobile',
      'cellphone',
      'telephone',
      'phone2',
    ],
    kraPin: ['krapin', 'pin', 'pinnumber', 'taxid', 'taxnumber'],
    balance: ['accountbalance', 'balance', 'balancedue'],
    storeCredit: ['storecredit', 'credit'],
  },
  vendors: {
    name: ['vendorname', 'companyname', 'company', 'vendor', 'name'],
    code: ['vendorcode', 'vendorid', 'code'],
    contactFirst: ['firstname', 'contactfirstname', 'contactname', 'contact'],
    contactLast: ['lastname', 'contactlastname'],
    phone: ['phone', 'phone1', 'phonenumber', 'mobile', 'telephone'],
    email: ['email', 'emailaddress'],
    kraPin: ['krapin', 'pin', 'pinnumber', 'taxid', 'taxnumber'],
    address: ['address', 'address1', 'street', 'street1'],
    city: ['city', 'town'],
  },
};

export const FIELDS = Object.fromEntries(
  Object.entries(ALIASES).map(([k, v]) => [k, Object.keys(v)]),
) as Record<Kind, string[]>;

const squash = (h: string) => h.toLowerCase().replace(/[^a-z0-9]/g, '');

/** The file column to read for each field: the owner's choice where given (empty = none), otherwise found by name. */
export function resolveColumns(
  kind: Kind,
  headers: string[],
  chosen: Columns = {},
): Columns {
  const out: Columns = {};
  const byKey = new Map<string, string>();
  for (const h of headers) if (!byKey.has(squash(h))) byKey.set(squash(h), h);
  const taken = new Set(
    Object.values(chosen).filter((c): c is string => typeof c === 'string'),
  );
  for (const [field, aliases] of Object.entries(ALIASES[kind])) {
    if (field in chosen) {
      const c = chosen[field];
      if (typeof c === 'string' && headers.includes(c)) out[field] = c;
      continue;
    }
    const hit = aliases
      .map((a) => byKey.get(a))
      .find((h) => h && !taken.has(h));
    if (hit) {
      out[field] = hit;
      taken.add(hit);
    }
  }
  return out;
}

const read = (raw: RawRow, columns: Columns, field: string) =>
  columns[field] ? cell(raw[columns[field]]) : '';

function plainNumber(text: string): string {
  return text
    .replace(/^(KSh|Ksh|KES|Kshs|\$)\.?\s*/i, '')
    .replace(/[\s,]/g, '');
}

/** Money as integer cents, or null when it is not a number. Brackets mean negative, as accounting reports print it. */
export function cents(text: string): number | null {
  let t = plainNumber(text);
  const negative = /^\(.*\)$/.test(t) || t.startsWith('-');
  t = t.replace(/[()]/g, '').replace(/^-/, '');
  if (!/^\d{1,12}(\.\d{1,2})?$/.test(t)) return null;
  const [whole, frac = ''] = t.split('.');
  const value = Number(whole) * 100 + Number(frac.padEnd(2, '0'));
  return negative ? -value : value;
}

export function phone(text: string): string | null {
  if (!text) return null;
  const kenyan = normalizeKenyanPhone(text);
  if (kenyan) return kenyan;
  const cleaned = text.replace(/[^\d+]/g, '');
  return /^\+?\d{6,18}$/.test(cleaned) ? cleaned : null;
}

const WEIGHT_UNITS =
  /^(kg|kgs|kilo|kilos|kilograms?|g|gm|gms|grams?|l|ltr|ltrs|litres?|liters?|ml)$/i;

/**
 * QuickBooks POS items as rows of the Zaroda product import (same row order, so row numbers stay the same).
 * Tax codes are turned into Zaroda tax class names through taxMap; codes with no tax class are listed.
 */
export function mapItems(
  rows: RawRow[],
  columns: Columns,
  taxMap: Record<string, string> = {},
) {
  const warnings: Warning[] = [];
  const taxCodes = new Set<string>();
  const nameCount = new Map<string, number>();
  for (const raw of rows) {
    const n = read(raw, columns, 'name').toLowerCase();
    if (n) nameCount.set(n, (nameCount.get(n) ?? 0) + 1);
  }

  const mapped = rows.map((raw, index) => {
    const row = index + 2;
    const name = read(raw, columns, 'name');
    const sku = read(raw, columns, 'sku');
    let variant = [read(raw, columns, 'attribute'), read(raw, columns, 'size')]
      .filter(Boolean)
      .join(' / ');
    // Two QuickBooks items with the same name and no attribute or size become options of one product, told apart by code.
    if (!variant && (nameCount.get(name.toLowerCase()) ?? 0) > 1) variant = sku;

    let barcode = read(raw, columns, 'barcode');
    if (/e\+?\d+$/i.test(barcode)) {
      warnings.push({
        row,
        message: `The barcode "${barcode}" was spoilt by Excel (shown as a power of ten). It was left out. Re-export the file without opening it in Excel to keep it.`,
      });
      barcode = '';
    }

    const costText = plainNumber(read(raw, columns, 'cost'));
    const unit = read(raw, columns, 'unit');
    let quantity = plainNumber(read(raw, columns, 'quantity'));
    if (quantity.startsWith('-')) {
      warnings.push({
        row,
        message: `QuickBooks shows ${quantity} in stock. It starts at 0 here; count it after the import.`,
      });
      quantity = '0';
    }

    const code = read(raw, columns, 'taxCode');
    let taxClass = '';
    if (code) {
      if (typeof taxMap[code] === 'string') taxClass = taxMap[code];
      else taxCodes.add(code);
    }

    return {
      product_name: name,
      category: read(raw, columns, 'department'),
      tax_class: taxClass,
      variant_name: variant,
      sku,
      price: plainNumber(read(raw, columns, 'price')),
      cost: Number(costText) === 0 ? '' : costText,
      barcode,
      quantity_mode: WEIGHT_UNITS.test(unit) ? 'WEIGHT' : 'COUNT',
      opening_stock: quantity,
    };
  });
  return { rows: mapped, warnings, taxCodes: Array.from(taxCodes) };
}

/** Product import field -> the QuickBooks field it came from, so problems name the column in the owner's file. */
export const ITEM_SOURCE: Record<string, string> = {
  product_name: 'name',
  category: 'department',
  tax_class: 'taxCode',
  variant_name: 'attribute',
  sku: 'sku',
  price: 'price',
  cost: 'cost',
  barcode: 'barcode',
  quantity_mode: 'unit',
  opening_stock: 'quantity',
};

export interface PlannedCustomer {
  name: string;
  phone: string | null;
  kraPin: string | null;
}

/** QuickBooks POS customers. Ones already here (same phone, or same name with no phone) are skipped, so a file can be imported again safely. */
export function planCustomers(
  rows: RawRow[],
  columns: Columns,
  existing: { phones: Set<string>; names: Set<string> },
) {
  const errors: RowError[] = [];
  const warnings: Warning[] = [];
  const customers: PlannedCustomer[] = [];
  const seenPhone = new Map<string, number>();
  const seenName = new Set<string>();
  let skipped = 0;
  const balances = { count: 0, cents: 0 };
  const credits = { count: 0, cents: 0 };

  rows.forEach((raw, index) => {
    const row = index + 2;
    const full = read(raw, columns, 'fullName');
    const person = [
      read(raw, columns, 'firstName'),
      read(raw, columns, 'lastName'),
    ]
      .filter(Boolean)
      .join(' ');
    const name = read(raw, columns, 'company') || full || person;
    if (!name)
      return errors.push({
        row,
        field: 'name',
        message: 'The customer has no name',
      });
    if (name.length > 200)
      return errors.push({
        row,
        field: 'name',
        message: 'The name is longer than 200 letters',
      });

    const phoneText = read(raw, columns, 'phone');
    let tel = phone(phoneText);
    if (phoneText && !tel)
      warnings.push({
        row,
        message: `"${phoneText}" is not a phone number. The customer is imported without one.`,
      });
    if (tel && seenPhone.has(tel)) {
      warnings.push({
        row,
        message: `The phone ${phoneText} is also on row ${seenPhone.get(tel)}. This customer is imported without it.`,
      });
      tel = null;
    }

    const key = `${name.toLowerCase()}|`;
    if (
      (tel && existing.phones.has(tel)) ||
      (!tel && (existing.names.has(key) || seenName.has(key)))
    ) {
      skipped++;
      return;
    }
    if (tel) seenPhone.set(tel, row);
    else seenName.add(key);

    const pinText = read(raw, columns, 'kraPin')
      .toUpperCase()
      .replace(/\s/g, '');
    let kraPin: string | null = null;
    if (pinText) {
      if (KRA_PIN_PATTERN.test(pinText)) kraPin = pinText;
      else
        warnings.push({
          row,
          message: `"${pinText}" is not a KRA PIN (a letter, nine digits and a letter). It was left out.`,
        });
    }

    // A negative balance is money the shop owes the customer, as is store credit.
    const owed = cents(read(raw, columns, 'balance')) ?? 0;
    const credit =
      (cents(read(raw, columns, 'storeCredit')) ?? 0) - Math.min(owed, 0);
    if (owed > 0) {
      balances.count++;
      balances.cents += owed;
    }
    if (credit > 0) {
      credits.count++;
      credits.cents += credit;
    }
    customers.push({ name, phone: tel, kraPin });
  });

  return {
    errors,
    warnings,
    customers,
    summary: {
      rows: rows.length,
      toCreate: customers.length,
      skippedExisting: skipped,
      withPhone: customers.filter((c) => c.phone).length,
      balances,
      credits,
    },
  };
}

export interface PlannedVendor {
  name: string;
  phone: string | null;
  email: string | null;
  kraPin: string | null;
  notes: string | null;
}

/** QuickBooks POS vendors as Zaroda suppliers. A supplier whose name is already here is skipped. */
export function planVendors(
  rows: RawRow[],
  columns: Columns,
  existingNames: Set<string>,
) {
  const errors: RowError[] = [];
  const warnings: Warning[] = [];
  const vendors: PlannedVendor[] = [];
  const seen = new Map<string, number>();
  let skipped = 0;

  rows.forEach((raw, index) => {
    const row = index + 2;
    const name = read(raw, columns, 'name');
    if (!name)
      return errors.push({
        row,
        field: 'name',
        message: 'The vendor has no name',
      });
    if (name.length > 200)
      return errors.push({
        row,
        field: 'name',
        message: 'The name is longer than 200 letters',
      });
    const key = name.toLowerCase();
    if (existingNames.has(key)) {
      skipped++;
      return;
    }
    if (seen.has(key)) {
      warnings.push({
        row,
        message: `"${name}" is also on row ${seen.get(key)}. Only that one is imported.`,
      });
      return;
    }
    seen.set(key, row);

    const phoneText = read(raw, columns, 'phone');
    const tel = phone(phoneText);
    if (phoneText && !tel)
      warnings.push({
        row,
        message: `"${phoneText}" is not a phone number. It was left out.`,
      });

    const emailText = read(raw, columns, 'email');
    const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailText)
      ? emailText
      : null;
    if (emailText && !email)
      warnings.push({
        row,
        message: `"${emailText}" is not an email address. It was left out.`,
      });

    const pinText = read(raw, columns, 'kraPin')
      .toUpperCase()
      .replace(/\s/g, '');
    const kraPin = KRA_PIN_PATTERN.test(pinText) ? pinText : null;
    if (pinText && !kraPin)
      warnings.push({
        row,
        message: `"${pinText}" is not a KRA PIN. It was left out.`,
      });

    const contact = [
      read(raw, columns, 'contactFirst'),
      read(raw, columns, 'contactLast'),
    ]
      .filter(Boolean)
      .join(' ');
    const place = [read(raw, columns, 'address'), read(raw, columns, 'city')]
      .filter(Boolean)
      .join(', ');
    const code = read(raw, columns, 'code');
    const notes = [
      code && `QuickBooks POS vendor code ${code}`,
      contact && `Contact: ${contact}`,
      place,
    ]
      .filter(Boolean)
      .join('. ')
      .slice(0, 1000);
    vendors.push({ name, phone: tel, email, kraPin, notes: notes || null });
  });

  return {
    errors,
    warnings,
    vendors,
    summary: {
      rows: rows.length,
      toCreate: vendors.length,
      skippedExisting: skipped,
    },
  };
}
