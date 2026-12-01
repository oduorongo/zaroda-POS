import { expenseAccount } from './ledger-chart';
import { Draft, installationDraft, isBalanced, saleDraft, saleIncomeSplit } from './ledger-posting.util';

const amount = (d: Draft, account: string) => {
  const l = d.lines.find((x) => x.account === account);
  return l ? l.debit - l.credit : 0;
};

// curtains KES 20,000 and their installation KES 3,000, both with 16% VAT, paid by M-Pesa
const goods = { netCents: 1724138, taxCents: 275862 };
const fitting = { netCents: 258621, taxCents: 41379 };
const sale = (kind: 'service' | 'later', discountCents = 0) =>
  saleDraft({
    date: '2026-12-01',
    reference: 'abc',
    totalCents: 2300000 - discountCents,
    lines: [goods, { ...fitting, kind }],
    payments: [{ method: 'MPESA', amountCents: 2300000 - discountCents }],
    costCents: 1200000,
  });

describe('service income', () => {
  it('keeps installation apart from sales of goods', () => {
    const d = sale('service');
    expect(isBalanced(d.lines)).toBe(true);
    expect(amount(d, 'SALES')).toBe(-1724138);
    expect(amount(d, 'SERVICE_INCOME')).toBe(-258621);
    expect(amount(d, 'VAT_OUTPUT')).toBe(-317241);
    expect(amount(d, 'COGS')).toBe(1200000);
  });

  it('holds the fee for work to be done later, then moves it to income when done', () => {
    const d = sale('later');
    expect(isBalanced(d.lines)).toBe(true);
    expect(amount(d, 'SERVICE_INCOME')).toBe(0);
    expect(amount(d, 'SERVICE_UNEARNED')).toBe(-258621);
    const done = installationDraft({ date: '2026-12-08', reference: 'abc', amountCents: 258621, cancelled: false });
    expect(isBalanced(done.lines)).toBe(true);
    expect(amount(done, 'SERVICE_UNEARNED')).toBe(258621);
    expect(amount(done, 'SERVICE_INCOME')).toBe(-258621);
  });

  it('shares a discount across goods and services, and the parts add up', () => {
    const s = saleIncomeSplit(2070000, [goods, { ...fitting, kind: 'later' }]);
    const d = sale('later', 230000);
    expect(isBalanced(d.lines)).toBe(true);
    expect(s.goods + s.service + s.later).toBe(-amount(d, 'SALES') - amount(d, 'SERVICE_UNEARNED'));
    expect(s.later).toBe(232759);
  });

  it('leaves a sale with no services exactly as before', () => {
    const d = saleDraft({ date: '2026-12-01', reference: 'x', totalCents: 116000, lines: [{ netCents: 100000, taxCents: 16000 }], payments: [{ method: 'CASH', amountCents: 116000 }], costCents: 0 });
    expect(d.lines.map((l) => l.account).sort()).toEqual(['CASH', 'SALES', 'VAT_OUTPUT']);
  });

  it('posts installation costs to their own expense account', () => {
    expect(expenseAccount('INSTALLATION')).toBe('EXP_INSTALLATION');
  });
});
