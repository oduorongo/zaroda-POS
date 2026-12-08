import { validateImport } from '../catalog/catalog-import.util';
import { readFile, templateXlsx } from './data-import.util';
import { forType } from './templates-by-type';

const TYPES = ['RETAIL', 'RESTAURANT', 'PHARMACY', 'SALON', 'HOTEL', 'MANUFACTURING', 'SERVICE', 'SCHOOL_SUPPLIER', 'UNIFORM_MAKER', 'CONSTRUCTION', 'FARM'];
const col = (name: string, required = false) => ({ name, required, help: `${name} help`, example: 'x' });
const products = {
  kind: 'PRODUCTS',
  label: 'Products and opening stock',
  help: 'Your stock list.',
  columns: ['product_name', 'category', 'tax_class', 'variant_name', 'sku', 'price', 'cost', 'barcode', 'quantity_mode', 'opening_stock'].map((n) =>
    col(n, ['product_name', 'sku', 'price'].includes(n)),
  ).concat({ ...col('school_price'), forTypes: ['SCHOOL_SUPPLIER', 'UNIFORM_MAKER'] } as ReturnType<typeof col>),
};
const customers = { kind: 'CUSTOMERS', label: 'Customers', help: 'Your customers.', columns: [col('name', true), col('phone'), col('kra_pin')] };
const empty = () => ({ skus: new Set<string>(), barcodes: new Set<string>(), taxClasses: new Map(), categories: new Map(), products: new Map() });

describe('import templates by business type', () => {
  it.each(TYPES)('%s example products pass the product checks', (type) => {
    const t = forType(products, type);
    const rows = t.rows.map((r) => Object.fromEntries(t.columns.map((c, i) => [c.name, r[i]])));
    expect(rows.length).toBeGreaterThan(1);
    expect(validateImport(rows, empty(), true).errors).toEqual([]);
  });

  it('gives a farm its own words and examples, not a shop', () => {
    const shop = forType(products, 'RETAIL');
    const farm = forType(products, 'FARM');
    expect(farm.label).toBe('Farm products and opening stock');
    expect(farm.rows.map((r) => r[0])).toContain('Fresh milk');
    expect(shop.rows.map((r) => r[0])).not.toContain('Fresh milk');
    expect(forType(customers, 'FARM').label).toBe('Buyers');
    expect(forType(customers, 'CONSTRUCTION').label).toBe('Clients');
    expect(forType(customers, 'RETAIL').label).toBe('Customers');
  });

  it('gives the school price column only to school suppliers and uniform makers, with an example school price', () => {
    const school = forType(products, 'SCHOOL_SUPPLIER');
    const at = school.columns.findIndex((c) => c.name === 'school_price');
    expect(at).toBeGreaterThan(-1);
    expect(school.rows[0][at]).toBe('55');
    expect(forType(products, 'UNIFORM_MAKER').columns.some((c) => c.name === 'school_price')).toBe(true);
    expect(forType(products, 'RETAIL').columns.some((c) => c.name === 'school_price')).toBe(false);
    expect(forType(products, 'FARM').columns.some((c) => c.name === 'school_price')).toBe(false);
  });

  it('keeps the columns and falls back to the shop examples for an unknown type', () => {
    const t = forType(customers, 'SOMETHING_NEW');
    expect(t.columns.map((c) => c.name)).toEqual(['name', 'phone', 'kra_pin']);
    expect(t.rows[0][0]).toBe('Jane Wanjiru');
  });

  it('writes every example row into the template', async () => {
    const t = forType(products, 'FARM');
    const { headers, rows } = await readFile('t.xlsx', await templateXlsx(t));
    expect(headers).toEqual(t.columns.map((c) => c.name));
    expect(rows).toHaveLength(t.rows.length);
    expect(rows[1].product_name).toBe('Eggs');
  });
});
