import {
  cents,
  mapItems,
  phone,
  planCustomers,
  planVendors,
  resolveColumns,
} from './qbpos-import.util';

const ITEM_HEADERS = [
  'Item Number',
  'Item Name',
  'Attribute',
  'Size',
  'Department Name',
  'UPC',
  'Alternate Lookup',
  'Regular Price',
  'Average Unit Cost',
  'Tax Code',
  'On-Hand Qty',
  'Unit of Measure',
];

describe('resolveColumns', () => {
  it('finds QuickBooks POS item columns by name', () => {
    const c = resolveColumns('items', ITEM_HEADERS);
    expect(c).toMatchObject({
      name: 'Item Name',
      sku: 'Item Number',
      barcode: 'UPC',
      price: 'Regular Price',
      cost: 'Average Unit Cost',
      department: 'Department Name',
      taxCode: 'Tax Code',
      quantity: 'On-Hand Qty',
      unit: 'Unit of Measure',
    });
  });

  it('keeps the owner choice, including none, and does not reuse a chosen column', () => {
    const c = resolveColumns('items', ITEM_HEADERS, {
      sku: 'Alternate Lookup',
      barcode: '',
    });
    expect(c.sku).toBe('Alternate Lookup');
    expect(c.barcode).toBeUndefined();
  });

  it('ignores a chosen column that is not in the file', () => {
    expect(
      resolveColumns('items', ITEM_HEADERS, { price: 'Nope' }).price,
    ).toBeUndefined();
  });
});

describe('mapItems', () => {
  const columns = resolveColumns('items', ITEM_HEADERS);
  const item = (over: Record<string, string> = {}) => ({
    'Item Number': '1001',
    'Item Name': 'Sugar',
    Attribute: '',
    Size: '',
    'Department Name': 'Grocery',
    UPC: '6161100000011',
    'Regular Price': 'KSh 1,250.00',
    'Average Unit Cost': '980',
    'Tax Code': 'Tax',
    'On-Hand Qty': '12',
    'Unit of Measure': '',
    ...over,
  });

  it('turns an item into a product import row', () => {
    const { rows, warnings, taxCodes } = mapItems([item()], columns, {
      Tax: 'VAT 16%',
    });
    expect(rows[0]).toEqual({
      product_name: 'Sugar',
      category: 'Grocery',
      tax_class: 'VAT 16%',
      variant_name: '',
      sku: '1001',
      price: '1250.00',
      cost: '980',
      barcode: '6161100000011',
      quantity_mode: 'COUNT',
      opening_stock: '12',
    });
    expect(warnings).toEqual([]);
    expect(taxCodes).toEqual([]);
  });

  it('makes attribute and size the option name', () => {
    expect(
      mapItems([item({ Attribute: 'Red', Size: 'XL' })], columns).rows[0]
        .variant_name,
    ).toBe('Red / XL');
  });

  it('tells apart same-named items by their code', () => {
    const { rows } = mapItems(
      [item(), item({ 'Item Number': '1002' })],
      columns,
    );
    expect(rows.map((r) => r.variant_name)).toEqual(['1001', '1002']);
  });

  it('starts negative stock at 0 with a warning', () => {
    const { rows, warnings } = mapItems(
      [item({ 'On-Hand Qty': '-3' })],
      columns,
    );
    expect(rows[0].opening_stock).toBe('0');
    expect(warnings[0].row).toBe(2);
  });

  it('drops a barcode spoilt by Excel', () => {
    const { rows, warnings } = mapItems([item({ UPC: '6.16E+12' })], columns);
    expect(rows[0].barcode).toBe('');
    expect(warnings).toHaveLength(1);
  });

  it('lists tax codes that have no tax class and leaves zero cost empty', () => {
    const { rows, taxCodes } = mapItems(
      [item({ 'Average Unit Cost': '0.00' })],
      columns,
    );
    expect(taxCodes).toEqual(['Tax']);
    expect(rows[0].tax_class).toBe('');
    expect(rows[0].cost).toBe('');
  });

  it('sells by weight when the unit is a weight or volume', () => {
    expect(
      mapItems([item({ 'Unit of Measure': 'Kg' })], columns).rows[0]
        .quantity_mode,
    ).toBe('WEIGHT');
  });
});

describe('cents and phone', () => {
  it('reads money exactly', () => {
    expect(cents('1,234.5')).toBe(123450);
    expect(cents('(200.00)')).toBe(-20000);
    expect(cents('KSh 0.10')).toBe(10);
    expect(cents('abc')).toBeNull();
  });
  it('normalizes Kenyan phones', () => {
    expect(phone('0712 345 678')).toBe('254712345678');
    expect(phone('n/a')).toBeNull();
  });
});

describe('planCustomers', () => {
  const columns = resolveColumns('customers', [
    'First Name',
    'Last Name',
    'Company Name',
    'Phone',
    'Account Balance',
    'Store Credit',
  ]);
  const c = (over: Record<string, string> = {}) => ({
    'First Name': 'Achieng',
    'Last Name': 'Otieno',
    'Company Name': '',
    Phone: '0712345678',
    'Account Balance': '',
    'Store Credit': '',
    ...over,
  });
  const none = { phones: new Set<string>(), names: new Set<string>() };

  it('names a person or a company', () => {
    const { customers } = planCustomers(
      [c(), c({ 'Company Name': 'Uriri Hardware', Phone: '0722000000' })],
      columns,
      none,
    );
    expect(customers.map((x) => x.name)).toEqual([
      'Achieng Otieno',
      'Uriri Hardware',
    ]);
    expect(customers[0].phone).toBe('254712345678');
  });

  it('skips customers already here, so the file can be imported again', () => {
    const r = planCustomers(
      [c(), c({ 'First Name': 'Juma', Phone: '' })],
      columns,
      { phones: new Set(['254712345678']), names: new Set(['juma otieno|']) },
    );
    expect(r.customers).toEqual([]);
    expect(r.summary.skippedExisting).toBe(2);
  });

  it('keeps a repeated phone only on its first customer', () => {
    const r = planCustomers([c(), c({ 'First Name': 'Juma' })], columns, none);
    expect(r.customers[1].phone).toBeNull();
    expect(r.warnings[0].row).toBe(3);
  });

  it('adds up balances and store credit in cents', () => {
    const r = planCustomers(
      [
        c({ 'Account Balance': '100.10' }),
        c({
          Phone: '0733000000',
          'Account Balance': '0.20',
          'Store Credit': '50',
        }),
      ],
      columns,
      none,
    );
    expect(r.summary.balances).toEqual({ count: 2, cents: 10030 });
    expect(r.summary.credits).toEqual({ count: 1, cents: 5000 });
  });

  it('counts a negative balance as credit', () => {
    const r = planCustomers(
      [c({ 'Account Balance': '(25.00)' })],
      columns,
      none,
    );
    expect(r.summary.balances).toEqual({ count: 0, cents: 0 });
    expect(r.summary.credits).toEqual({ count: 1, cents: 2500 });
  });

  it('rejects a customer with no name', () => {
    expect(
      planCustomers([c({ 'First Name': '', 'Last Name': '' })], columns, none)
        .errors[0],
    ).toMatchObject({ row: 2, field: 'name' });
  });
});

describe('planVendors', () => {
  const columns = resolveColumns('vendors', [
    'Vendor Code',
    'Company Name',
    'First Name',
    'Phone',
    'EMail',
    'City',
  ]);
  const v = (over: Record<string, string> = {}) => ({
    'Vendor Code': 'BID',
    'Company Name': 'Bidco',
    'First Name': 'Wanjiru',
    Phone: '0700111222',
    EMail: 'sales@bidco.example',
    City: 'Thika',
    ...over,
  });

  it('makes a supplier with notes from the extra columns', () => {
    const { vendors } = planVendors([v()], columns, new Set());
    expect(vendors[0]).toEqual({
      name: 'Bidco',
      phone: '254700111222',
      email: 'sales@bidco.example',
      kraPin: null,
      notes: 'QuickBooks POS vendor code BID. Contact: Wanjiru. Thika',
    });
  });

  it('skips suppliers already here and repeats in the file', () => {
    const r = planVendors(
      [v(), v({ 'Company Name': 'Kapa' }), v({ 'Company Name': 'kapa' })],
      columns,
      new Set(['bidco']),
    );
    expect(r.vendors.map((x) => x.name)).toEqual(['Kapa']);
    expect(r.summary.skippedExisting).toBe(1);
    expect(r.warnings).toHaveLength(1);
  });

  it('leaves out a bad email', () => {
    const r = planVendors([v({ EMail: 'not-mail' })], columns, new Set());
    expect(r.vendors[0].email).toBeNull();
    expect(r.warnings).toHaveLength(1);
  });
});
