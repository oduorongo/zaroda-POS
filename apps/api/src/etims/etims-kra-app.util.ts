import { buildLines, SaleLine, TaxLetter } from './etims-sales.util';

/** The tax type to pick in KRA's eTIMS app: A exempt, B 16%, C zero-rated, D non-VAT, E 8%. */
export function kraAppLetter(
  taxClass: { rate: number; isExempt: boolean } | null,
): TaxLetter {
  if (!taxClass) return 'D';
  if (taxClass.isExempt) return 'A';
  const percent = Math.round(taxClass.rate * 10000) / 100;
  if (percent === 0) return 'C';
  if (percent === 8) return 'E';
  return 'B';
}

export interface KraAppLineIn extends SaleLine {
  name: string;
  letter: TaxLetter;
}

export interface KraAppLine {
  name: string;
  quantity: number;
  /** Price per unit with VAT in it, before any discount: what KRA's app asks for. */
  unitPrice: number;
  discount: number;
  total: number;
  tax: number;
  letter: TaxLetter;
}

/** A sale's lines as they are typed into KRA's eTIMS app: prices with VAT in them and the discount shared out, adding up to what was paid. */
export function kraAppLines(lines: KraAppLineIn[], saleTotal: number) {
  const built = buildLines(
    lines,
    lines.map((l) => ({
      itemCd: '',
      itemClsCd: '',
      itemTyCd: '',
      itemNm: l.name,
      bcd: null,
      pkgUnitCd: '',
      qtyUnitCd: '',
      taxTyCd: l.letter,
    })),
    saleTotal,
  );
  const out: KraAppLine[] = built.map((b, i) => ({
    name: lines[i].name,
    quantity: b.qty,
    unitPrice: b.prc,
    discount: b.dcAmt,
    total: b.totAmt,
    tax: b.taxAmt,
    letter: lines[i].letter,
  }));
  const cents = (n: number) => Math.round(n * 100);
  return {
    lines: out,
    total: out.reduce((s, l) => s + cents(l.total), 0) / 100,
    tax: out.reduce((s, l) => s + cents(l.tax), 0) / 100,
  };
}

/** A KRA PIN: a letter, nine digits, a letter (e.g. P051234567X). */
export const isKraPin = (pin: string) => /^[A-Z]\d{9}[A-Z]$/.test(pin);
