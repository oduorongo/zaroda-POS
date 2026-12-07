import { Workbook } from 'exceljs';
import {
  headerKey,
  headerProblems,
  limitMessage,
  overLimits,
  parseCsv,
  readFile,
  rowCountProblem,
  templateXlsx,
  undoWindowOpen,
} from './data-import.util';

const columns = [
  { name: 'name', required: true, help: 'Name' },
  { name: 'phone', help: 'Phone' },
];

describe('data import files', () => {
  it('reads quoted CSV cells with commas, quotes and line breaks', () => {
    expect(
      parseCsv(
        '\uFEFFname,notes\r\n"Otieno, J","said ""hi""\nthen left"\r\nWanjiru,',
      ),
    ).toEqual([
      ['name', 'notes'],
      ['Otieno, J', 'said "hi"\nthen left'],
      ['Wanjiru', ''],
    ]);
  });

  it('matches headers however they are written', () => {
    expect(headerKey(' Opening Stock ')).toBe('opening_stock');
    expect(headerKey('KRA-PIN')).toBe('kra_pin');
  });

  it('keeps inner empty rows so row numbers match the sheet, and drops trailing ones', async () => {
    const { headers, rows } = await readFile(
      'c.csv',
      Buffer.from('Name,Phone\nJane,0712345678\n,\nPeter,\n,\n\n'),
    );
    expect(headers).toEqual(['name', 'phone']);
    expect(rows).toEqual([
      { name: 'Jane', phone: '0712345678' },
      { name: '', phone: '' },
      { name: 'Peter', phone: '' },
    ]);
  });

  it('reads the first sheet of an xlsx, with dates as YYYY-MM-DD', async () => {
    const book = new Workbook();
    const sheet = book.addWorksheet('S');
    sheet.addRow(['name', 'bill_date', 'amount']);
    sheet.addRow([
      'Uriri Wholesalers',
      new Date(Date.UTC(2026, 10, 20)),
      18500,
    ]);
    const { rows } = await readFile(
      'f.XLSX',
      Buffer.from(await book.xlsx.writeBuffer()),
    );
    expect(rows).toEqual([
      { name: 'Uriri Wholesalers', bill_date: '2026-11-20', amount: '18500' },
    ]);
  });

  it('refuses other file types', async () => {
    await expect(readFile('f.pdf', Buffer.from(''))).rejects.toThrow(
      '.xlsx or .csv',
    );
  });

  it('builds a template that reads back as its own columns', async () => {
    const t = await templateXlsx({
      label: 'Customers',
      help: 'One row per customer',
      columns: [
        ...columns.slice(0, 1),
        { ...columns[1], example: '0712345678' },
      ],
    });
    const { headers, rows } = await readFile('t.xlsx', t);
    expect(headers).toEqual(['name', 'phone']);
    expect(rows).toEqual([{ name: '', phone: '0712345678' }]);
  });

  it('names missing and unknown columns', () => {
    expect(headerProblems(['phone', 'colour'], columns)).toEqual([
      {
        row: 1,
        field: 'name',
        message: 'The column name is missing. Use the template.',
      },
      {
        row: 1,
        field: 'colour',
        message: 'The template has no column colour. Rename or remove it.',
      },
    ]);
    expect(headerProblems(['name'], columns)).toEqual([]);
  });

  it('limits rows per file', () => {
    expect(rowCountProblem(0)).toMatch(/no rows/);
    expect(rowCountProblem(5000)).toBeNull();
    expect(rowCountProblem(5001)).toMatch(/at most 5,000/);
  });

  it('lets a first import go over a count limit, and blocks a later one', () => {
    const limits = [
      { label: 'Head', after: 140, limit: 100 },
      { label: 'Birds', after: 50, limit: 200 },
      { label: 'Acres', after: 900, limit: null },
    ];
    expect(overLimits(limits, true)).toEqual({
      over: [limits[0]],
      blocked: false,
    });
    expect(overLimits(limits, false)).toEqual({
      over: [limits[0]],
      blocked: true,
    });
    expect(overLimits(undefined, false)).toEqual({ over: [], blocked: false });
    expect(limitMessage(limits[0], true)).toMatch(
      /first import of this kind it is allowed and you keep them all/,
    );
    expect(limitMessage(limits[0], false)).toMatch(
      /Upgrade your plan, or remove rows/,
    );
  });

  it('allows undo for 14 days', () => {
    const now = new Date('2026-12-21T10:00:00Z');
    expect(undoWindowOpen(new Date('2026-12-07T10:00:00Z'), now)).toBe(true);
    expect(undoWindowOpen(new Date('2026-12-07T09:59:00Z'), now)).toBe(false);
  });
});
