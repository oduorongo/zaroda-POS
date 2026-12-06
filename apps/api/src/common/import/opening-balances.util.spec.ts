import { checkPayableRows, checkReceivableRows, parseAmountCents, parseDay, supplierNameKey } from './opening-balances.util';

const AS_OF = '2026-12-31';
const schools = [
  { id: 's1', name: "St. Mary's Girls Sec. Sch.", phone: '254711000001' },
  { id: 's2', name: 'Kisumu Boys High School', phone: '254711000002' },
];

describe('parsing', () => {
  it('reads amounts and dates the way people type them', () => {
    expect(parseAmountCents('12,500.50')).toBe(1250050);
    expect(parseAmountCents('KES 3,000')).toBe(300000);
    expect(parseAmountCents('abc')).toBeNull();
    expect(parseDay('2026-03-01')).toBe('2026-03-01');
    expect(parseDay('1/3/2026')).toBe('2026-03-01');
    expect(parseDay('31/02/2026')).toBeNull();
    expect(parseDay('')).toBeNull();
  });

  it('treats "Ltd" and "Limited" as the same supplier', () => {
    expect(supplierNameKey('Uriri Books Limited')).toBe(supplierNameKey('URIRI BOOKS LTD.'));
    expect(supplierNameKey('Uriri Books Ltd')).not.toBe(supplierNameKey('Uriri Stationers Ltd'));
  });
});

describe('checkReceivableRows', () => {
  it('attaches a balance to a school already on the books, whatever the spelling', () => {
    const r = checkReceivableRows([{ school: 'Saint Marys Girls Secondary School', amount: '45,000', invoice_number: '881', invoice_date: '15/10/2026' }], schools, AS_OF);
    expect(r.errors).toEqual([]);
    expect(r.items).toEqual([{ row: 2, schoolKey: expect.any(String), schoolId: 's1', schoolName: "St. Mary's Girls Sec. Sch.", reference: '881', issueDate: '2026-10-15', dueDate: null, amountCents: 4500000 }]);
    expect(r.newSchools).toEqual([]);
  });

  it('creates a new school once, however many of its invoices are listed', () => {
    const r = checkReceivableRows(
      [
        { school: 'Maseno Primary', phone: '0722 000 111', contact: 'Head teacher', amount: '1000' },
        { school: 'Maseno Pri.', phone: '0722000111', amount: '2000' },
      ],
      schools,
      AS_OF,
    );
    expect(r.errors).toEqual([]);
    expect(r.newSchools).toHaveLength(1);
    expect(r.newSchools[0]).toMatchObject({ name: 'Maseno Primary', phone: '254722000111', contactName: 'Head teacher' });
    expect(r.items.map((i) => i.issueDate)).toEqual([AS_OF, AS_OF]);
  });

  it('lists every problem with its row', () => {
    const r = checkReceivableRows(
      [
        { school: 'New School', amount: '500' },
        { school: 'Other School', phone: '0711000002', amount: '500' },
        { school: 'Kisumu Boys High', amount: '0' },
        { school: 'Kisumu Boys High', amount: '10', invoice_date: '2027-01-05' },
        { school: 'Kisumu Boys High', amount: '10', invoice_number: 'A1' },
        { school: 'Kisumu Boys HS', amount: '10', invoice_number: 'A1' },
        { school: 'Kisumu Boys HS', amount: '10', invoice_date: '2026-10-01', due_date: '2026-09-01' },
      ],
      schools,
      AS_OF,
    );
    expect(r.errors.map((e) => [e.row, e.field])).toEqual([
      [2, 'phone'],
      [3, 'phone'],
      [4, 'amount'],
      [5, 'invoice_date'],
      [7, 'invoice_number'],
      [8, 'due_date'],
    ]);
  });
});

describe('checkPayableRows', () => {
  it('matches suppliers by name and numbers bills that have no number', () => {
    const r = checkPayableRows(
      [
        { supplier: 'Uriri Books Limited', amount: '20,000' },
        { supplier: 'URIRI BOOKS LTD', amount: '5,000' },
        { supplier: 'Kenya Paper Mills', phone: '0733 111 222', bill_number: 'KP-77', bill_date: '2026-11-02', amount: '7,500.25' },
      ],
      [{ id: 'p1', name: 'Uriri Books Ltd' }],
      AS_OF,
    );
    expect(r.errors).toEqual([]);
    expect(r.items.map((i) => [i.supplierId, i.reference, i.amountCents])).toEqual([
      ['p1', 'OPENING-1', 2000000],
      ['p1', 'OPENING-2', 500000],
      [null, 'KP-77', 750025],
    ]);
    expect(r.newSuppliers).toEqual([{ key: supplierNameKey('Kenya Paper Mills'), name: 'Kenya Paper Mills', phone: '254733111222' }]);
  });

  it('refuses the same bill twice and a missing supplier', () => {
    const r = checkPayableRows(
      [
        { supplier: 'A Ltd', bill_number: '1', amount: '5' },
        { supplier: 'A Limited', bill_number: '1', amount: '5' },
        { supplier: '', amount: '5' },
      ],
      [],
      AS_OF,
    );
    expect(r.errors.map((e) => [e.row, e.field])).toEqual([
      [3, 'bill_number'],
      [4, 'supplier'],
    ]);
  });
});
