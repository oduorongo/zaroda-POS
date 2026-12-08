import { convenienceFeeFor, totalWithFee } from './convenience-fee';

describe('convenienceFeeFor', () => {
  it('is 3% rounded to the nearest shilling', () => {
    expect(convenienceFeeFor(1000, 0.03)).toBe(30);
    expect(convenienceFeeFor(850, 0.03)).toBe(26); // 25.5 -> 26
    expect(convenienceFeeFor(840, 0.03)).toBe(25); // 25.2 -> 25
    expect(convenienceFeeFor(100, 0.03)).toBe(3);
  });

  it('rounds small carts to the nearest shilling too, possibly to nothing', () => {
    expect(convenienceFeeFor(20, 0.03)).toBe(1); // 0.6
    expect(convenienceFeeFor(10, 0.03)).toBe(0); // 0.3
  });

  it('is nothing for an empty cart or a zero rate (a shop Zaroda has exempted)', () => {
    expect(convenienceFeeFor(0, 0.03)).toBe(0);
    expect(convenienceFeeFor(500, 0)).toBe(0);
    expect(convenienceFeeFor(500, -1)).toBe(0);
  });
});

describe('the cap', () => {
  it('never goes above KES 1,230', () => {
    expect(convenienceFeeFor(41000, 0.03)).toBe(1230); // exactly 3%
    expect(convenienceFeeFor(41016, 0.03)).toBe(1230); // 1230.48 -> 1230
    expect(convenienceFeeFor(41017, 0.03)).toBe(1230); // 1230.51 would round to 1231
    expect(convenienceFeeFor(250000, 0.03)).toBe(1230);
    expect(convenienceFeeFor(40000, 0.03)).toBe(1200); // under the cap: 3%
  });

  it('never charges more than 3%, whatever rate a shop has', () => {
    expect(convenienceFeeFor(1000, 0.05)).toBe(30);
    expect(convenienceFeeFor(1000, 0.02)).toBe(20); // a lower rate stays lower
    expect(convenienceFeeFor(100000, 0.02)).toBe(1230);
  });

  it('caps the total the shopper pays', () => {
    expect(totalWithFee(100000, 0.03)).toEqual({ fee: 1230, amountDue: 101230 });
  });
});

describe('totalWithFee', () => {
  it('adds the fee to the items, which are rounded up to a whole shilling', () => {
    expect(totalWithFee(1000, 0.03)).toEqual({ fee: 30, amountDue: 1030 });
    expect(totalWithFee(499.5, 0.03)).toEqual({ fee: 15, amountDue: 515 }); // 14.985 -> 15; items 500
  });

  it('charges no fee when the rate is zero', () => {
    expect(totalWithFee(250.4, 0)).toEqual({ fee: 0, amountDue: 251 });
  });
});
