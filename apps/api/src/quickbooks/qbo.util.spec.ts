import {
  amount,
  buildJournal,
  daysBetween,
  faultMessage,
  fingerprint,
  isStale,
  netLines,
  suggestMap,
} from './qbo.util';

const map = {
  cash: { id: '35', name: 'Cash', type: 'Bank' },
  sales: { id: '79', name: 'Sales', type: 'Income' },
  vat: { id: '90', name: 'VAT owed', type: 'Other Current Liability' },
  ar: { id: '84', name: 'Debtors', type: 'Accounts Receivable' },
};
const names = new Map([
  ['cash', 'Cash on hand'],
  ['sales', 'Sales'],
  ['vat', 'VAT owed to KRA'],
  ['ar', 'Customers who owe us'],
]);

describe('netLines', () => {
  it('nets each account and drops ones that come to nothing', () => {
    expect(
      netLines([
        { accountId: 'cash', debitCents: 11600, creditCents: 0 },
        { accountId: 'cash', debitCents: 0, creditCents: 1600 },
        { accountId: 'sales', debitCents: 0, creditCents: 10000 },
        { accountId: 'x', debitCents: 500, creditCents: 500 },
      ]),
    ).toEqual([
      { accountId: 'cash', netCents: 10000 },
      { accountId: 'sales', netCents: -10000 },
    ]);
  });
});

describe('buildJournal', () => {
  const day = [
    { accountId: 'cash', netCents: 11600 },
    { accountId: 'sales', netCents: -10000 },
    { accountId: 'vat', netCents: -1600 },
  ];

  it('makes one balanced entry for the day', () => {
    const { body, totalCents, missing } = buildJournal(
      '2026-12-03',
      day,
      map,
      names,
    );
    expect(missing).toEqual([]);
    expect(totalCents).toBe(11600);
    expect(body).toMatchObject({
      TxnDate: '2026-12-03',
      DocNumber: 'ZR-20261203',
    });
    expect(
      (body!.Line as unknown[]).map(
        (l) =>
          l as {
            Amount: number;
            JournalEntryLineDetail: {
              PostingType: string;
              AccountRef: { value: string };
            };
          },
      ),
    ).toEqual([
      expect.objectContaining({
        Amount: 116,
        Description: 'Cash on hand',
        JournalEntryLineDetail: {
          PostingType: 'Debit',
          AccountRef: { value: '35' },
        },
      }),
      expect.objectContaining({
        Amount: 100,
        JournalEntryLineDetail: {
          PostingType: 'Credit',
          AccountRef: { value: '79' },
        },
      }),
      expect.objectContaining({
        Amount: 16,
        JournalEntryLineDetail: {
          PostingType: 'Credit',
          AccountRef: { value: '90' },
        },
      }),
    ]);
  });

  it('names the accounts that still need a QuickBooks account and builds nothing', () => {
    const { body, missing } = buildJournal(
      '2026-12-03',
      day,
      { cash: map.cash },
      names,
    );
    expect(body).toBeNull();
    expect(missing).toEqual(['Sales', 'VAT owed to KRA']);
  });

  it('puts the customer on a debtors line', () => {
    const { body } = buildJournal(
      '2026-12-03',
      [
        { accountId: 'ar', netCents: 500 },
        { accountId: 'sales', netCents: -500 },
      ],
      map,
      names,
      { customerRef: '7' },
    );
    expect(
      (body!.Line as { JournalEntryLineDetail: unknown }[])[0]
        .JournalEntryLineDetail,
    ).toEqual({
      PostingType: 'Debit',
      AccountRef: { value: '84' },
      Entity: { Type: 'Customer', EntityRef: { value: '7' } },
    });
  });

  it('refuses a day that does not balance', () => {
    expect(() =>
      buildJournal(
        '2026-12-03',
        [{ accountId: 'cash', netCents: 1 }],
        map,
        names,
      ),
    ).toThrow('do not balance');
  });

  it('builds nothing for an empty day', () => {
    expect(buildJournal('2026-12-03', [], map, names).body).toBeNull();
  });
});

describe('fingerprint', () => {
  const lines = [{ accountId: 'cash', netCents: 100 }];
  it('changes when an amount or the matched account changes', () => {
    const base = fingerprint(lines, map);
    expect(fingerprint(lines, map)).toBe(base);
    expect(fingerprint([{ accountId: 'cash', netCents: 101 }], map)).not.toBe(
      base,
    );
    expect(fingerprint(lines, { cash: { ...map.cash, id: '36' } })).not.toBe(
      base,
    );
  });
});

describe('suggestMap', () => {
  const zaroda = [
    {
      id: 'z1',
      code: '1000',
      name: 'Cash on hand',
      type: 'ASSET',
      systemKey: 'CASH',
    },
    {
      id: 'z2',
      code: '4000',
      name: 'Sales',
      type: 'INCOME',
      systemKey: 'SALES',
    },
    {
      id: 'z3',
      code: '5000',
      name: 'Cost of goods sold',
      type: 'EXPENSE',
      systemKey: 'COGS',
    },
    {
      id: 'z4',
      code: '6900',
      name: 'Other expenses',
      type: 'EXPENSE',
      systemKey: 'EXP_OTHER',
    },
  ];
  const qbo = [
    { id: '1', name: 'Petty Cash', type: 'Bank' },
    { id: '2', name: 'Sales of Product Income', type: 'Income' },
    { id: '3', name: 'Cost of sales', type: 'Cost of Goods Sold' },
    { id: '4', name: 'Sales', type: 'Expense' },
  ];
  it('matches by name within the same kind of account, then by known hints, and keeps what was chosen', () => {
    const out = suggestMap(zaroda, qbo, { z4: qbo[0] });
    expect(out.z1.id).toBe('1');
    expect(out.z2.id).toBe('2');
    expect(out.z3.id).toBe('3');
    expect(out.z4.id).toBe('1');
  });
});

describe('helpers', () => {
  it('turns cents into the amount QuickBooks reads', () => {
    expect(amount(12345)).toBe(123.45);
    expect(amount(10)).toBe(0.1);
  });
  it('lists days with a limit', () => {
    expect(daysBetween('2026-12-30', '2027-01-02', 10)).toEqual([
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
    ]);
    expect(daysBetween('2026-12-30', '2027-01-02', 2)).toHaveLength(2);
  });
  it('reads QuickBooks errors', () => {
    const fault = {
      Fault: {
        Error: [
          {
            Message: 'Stale Object Error',
            Detail: 'You and someone else edited',
            code: '5010',
          },
        ],
      },
    };
    expect(faultMessage(fault)).toBe(
      'Stale Object Error: You and someone else edited',
    );
    expect(isStale(fault)).toBe(true);
    expect(isStale({})).toBe(false);
  });
});
