import { isKraPin, kraAppLetter, kraAppLines } from './etims-kra-app.util';

describe('kraAppLetter', () => {
  it('maps tax classes to KRA tax types', () => {
    expect(kraAppLetter(null)).toBe('D');
    expect(kraAppLetter({ rate: 0.16, isExempt: true })).toBe('A');
    expect(kraAppLetter({ rate: 0.16, isExempt: false })).toBe('B');
    expect(kraAppLetter({ rate: 0, isExempt: false })).toBe('C');
    expect(kraAppLetter({ rate: 0.08, isExempt: false })).toBe('E');
  });
});

describe('kraAppLines', () => {
  it('gives VAT-inclusive prices that add up to the sale total', () => {
    const r = kraAppLines(
      [
        { variantId: 'a', name: 'Sugar 1kg', quantity: 2, unitPrice: 100, taxAmount: 32, letter: 'B' },
        { variantId: 'b', name: 'Maize flour', quantity: 1, unitPrice: 150, taxAmount: 0, letter: 'A' },
      ],
      382,
    );
    expect(r.lines[0]).toMatchObject({ unitPrice: 116, quantity: 2, discount: 0, total: 232, tax: 32, letter: 'B' });
    expect(r.lines[1]).toMatchObject({ unitPrice: 150, total: 150, tax: 0, letter: 'A' });
    expect(r.total).toBe(382);
    expect(r.tax).toBe(32);
  });

  it('shares a discount between the lines', () => {
    const r = kraAppLines(
      [
        { variantId: 'a', name: 'A', quantity: 1, unitPrice: 100, taxAmount: 0, letter: 'D' },
        { variantId: 'b', name: 'B', quantity: 1, unitPrice: 300, taxAmount: 0, letter: 'D' },
      ],
      360,
    );
    expect(r.lines.map((l) => l.discount)).toEqual([10, 30]);
    expect(r.total).toBe(360);
  });
});

describe('isKraPin', () => {
  it('accepts a KRA PIN and refuses anything else', () => {
    expect(isKraPin('P051234567X')).toBe(true);
    expect(isKraPin('A123456789B')).toBe(true);
    expect(isKraPin('P05123456X')).toBe(false);
    expect(isKraPin('12345678901')).toBe(false);
  });
});
