import { Workbook, CellValue } from 'exceljs';
import {
  ImportColumn,
  ImportKind,
  ImportProblem,
  LimitCheck,
  RawRow,
} from './import-kind';

export const MAX_ROWS = 5000;
export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export const UNDO_DAYS = 14;

/** "Opening Stock " and "opening-stock" are the column opening_stock. */
export const headerKey = (h: string) =>
  h
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');

/** CSV as the spreadsheet saved it: quoted cells may hold commas, quotes ("") and line breaks. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const src = text.replace(/^﻿/, '');
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && cell === '') quoted = true;
    else if (c === ',') {
      row.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

const day = (d: Date) => d.toISOString().slice(0, 10);

function cellText(v: CellValue): string {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return day(v);
  if (typeof v === 'object') {
    if ('richText' in v) return v.richText.map((r) => r.text).join('');
    if ('result' in v) return cellText(v.result as CellValue);
    if ('text' in v) return String(v.text);
    if ('error' in v) return '';
  }
  return String(v);
}

async function xlsxGrid(buffer: Buffer): Promise<string[][]> {
  const book = new Workbook();
  await book.xlsx.load(buffer as unknown as ArrayBuffer);
  const sheet = book.worksheets[0];
  if (!sheet) return [];
  const grid: string[][] = [];
  sheet.eachRow({ includeEmpty: true }, (r, n) => {
    const values = r.values as CellValue[];
    grid[n - 1] = values.slice(1).map(cellText);
  });
  return Array.from(grid, (r) => r ?? []);
}

/** A file's first sheet (or CSV) as rows keyed by column; empty rows at the end are dropped, inner ones kept so row numbers match the sheet. */
export async function readFile(
  fileName: string,
  buffer: Buffer,
): Promise<{ headers: string[]; rows: RawRow[] }> {
  const name = fileName.toLowerCase();
  let grid: string[][];
  if (name.endsWith('.xlsx')) grid = await xlsxGrid(buffer);
  else if (name.endsWith('.csv')) grid = parseCsv(buffer.toString('utf8'));
  else throw new Error('Upload the filled-in template as .xlsx or .csv');
  const [head = [], ...body] = grid;
  const headers = head.map(headerKey);
  while (body.length && body[body.length - 1].every((c) => !c.trim()))
    body.pop();
  const rows = body.map((cells) =>
    Object.fromEntries(
      headers.map((h, i) => [h, (cells[i] ?? '').trim()]).filter(([h]) => h),
    ),
  );
  return { headers: headers.filter(Boolean), rows };
}

/** Columns the template needs but the file lacks, and columns the template does not have. */
export function headerProblems(
  headers: string[],
  columns: ImportColumn[],
): ImportProblem[] {
  const known = new Set(columns.map((c) => c.name));
  return [
    ...columns
      .filter((c) => c.required && !headers.includes(c.name))
      .map((c) => ({
        row: 1,
        field: c.name,
        message: `The column ${c.name} is missing. Use the template.`,
      })),
    ...headers
      .filter((h) => !known.has(h))
      .map((h) => ({
        row: 1,
        field: h,
        message: `The template has no column ${h}. Rename or remove it.`,
      })),
  ];
}

export function rowCountProblem(count: number): string | null {
  if (count === 0) return 'The file has no rows to import';
  if (count > MAX_ROWS)
    return `A file can have at most ${MAX_ROWS.toLocaleString('en-US')} rows. Split it into smaller files.`;
  return null;
}

/** Limits the import would go over. A first import of its kind is exempt: the business keeps all of it. */
export function overLimits(limits: LimitCheck[] = [], exempt: boolean) {
  const over = limits.filter((l) => l.limit !== null && l.after > l.limit);
  return { over, blocked: !exempt && over.length > 0 };
}

export function limitMessage(l: LimitCheck, exempt: boolean): string {
  return exempt
    ? `Your plan allows ${l.limit} ${l.label.toLowerCase()}; you would have ${l.after}. As your first import of this kind it is allowed and you keep them all. Adding more after it needs a bigger plan.`
    : `Your plan allows ${l.limit} ${l.label.toLowerCase()}; this import would bring you to ${l.after}. Upgrade your plan, or remove rows.`;
}

export function undoWindowOpen(createdAt: Date, now = new Date()): boolean {
  return now.getTime() - createdAt.getTime() <= UNDO_DAYS * 86_400_000;
}

/** The template: the columns with an example row, and a Help sheet saying what goes in each. */
export async function templateXlsx(
  kind: Pick<ImportKind, 'label' | 'help' | 'columns'> & { rows?: string[][] },
): Promise<Buffer> {
  const book = new Workbook();
  const sheet = book.addWorksheet(kind.label.slice(0, 31));
  sheet.addRow(kind.columns.map((c) => c.name));
  for (const r of kind.rows ?? [kind.columns.map((c) => c.example ?? '')])
    sheet.addRow(r);
  sheet.getRow(1).font = { bold: true };
  kind.columns.forEach((c, i) => {
    const col = sheet.getColumn(i + 1);
    col.width = Math.max(14, c.name.length + 2);
    col.numFmt = '@';
  });
  const help = book.addWorksheet('Help');
  help.addRow([kind.label]).font = { bold: true };
  help.addRow([kind.help]);
  help.addRow([
    'Fill in the first sheet, one row per record, and delete the example rows. Keep the column names.',
  ]);
  help.addRow([]);
  help.addRow(['Column', 'Required', 'What to put']).font = { bold: true };
  for (const c of kind.columns)
    help.addRow([c.name, c.required ? 'Yes' : 'No', c.help]);
  help.getColumn(1).width = 22;
  help.getColumn(3).width = 90;
  return Buffer.from(await book.xlsx.writeBuffer());
}
