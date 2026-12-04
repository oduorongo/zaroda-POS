"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Papa from "papaparse";
import { apiGet, apiPost, ApiError } from "../../../lib/api";
import { getSession, clearSession, isBackofficeRole, type Session } from "../../../lib/auth";
import { Nav } from "../../../components/nav";
import { PageHeader } from "../../../components/page-header";

type Kind = "vendors" | "items" | "customers";
interface Branch { id: string; name: string }
interface TaxClass { id: string; name: string }
interface Problem { row: number; field?: string; message: string }
interface Result {
  ok: boolean;
  needsColumns?: boolean;
  headers: string[];
  fields: string[];
  columns: Record<string, string>;
  errors: Problem[];
  warnings: Problem[];
  taxCodes?: string[];
  summary?: Record<string, unknown>;
}

const MAX_ROWS = 5000;
const button = "rounded-md bg-primary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-700 disabled:opacity-50";
const ghost = "rounded-md border border-border px-3 py-2 text-sm hover:bg-secondary-500/10 disabled:opacity-50";
const select = "mt-1 block w-full rounded-md border border-border bg-background p-2 text-sm";

const LABELS: Record<string, string> = {
  name: "Name", attribute: "Attribute", size: "Size", sku: "Item number (product code)", barcode: "UPC (barcode)", price: "Regular price",
  cost: "Cost", department: "Department (category)", taxCode: "Tax code", quantity: "Quantity on hand", unit: "Unit of measure",
  company: "Company name", fullName: "Customer name", firstName: "First name", lastName: "Last name", phone: "Phone", kraPin: "KRA PIN",
  balance: "Account balance", storeCredit: "Store credit", code: "Vendor code", contactFirst: "Contact first name", contactLast: "Contact last name",
  email: "Email", address: "Address", city: "City",
};

const STEPS: { kind: Kind; title: string; list: string; note: string }[] = [
  { kind: "vendors", title: "1. Suppliers", list: "Vendor List", note: "Each vendor becomes a supplier. Suppliers you already have (same name) are skipped." },
  { kind: "items", title: "2. Products and stock", list: "Item List", note: "Each item becomes a product. Items with the same name become options of one product (attribute and size make the option name). The quantity on hand becomes opening stock in the branch you choose, recorded as a stock movement." },
  { kind: "customers", title: "3. Customers", list: "Customer List", note: "Customers you already have (same phone, or same name with no phone) are skipped, so the same file can be imported again safely." },
];

const count = (n: number, word: string) => `${n.toLocaleString()} ${word}${n === 1 ? "" : "s"}`;
const ksh = (cents: number) => `KES ${(cents / 100).toLocaleString("en-KE", { minimumFractionDigits: 2 })}`;

/** Moving a shop from QuickBooks Desktop Point of Sale: its vendor, item and customer lists, each checked before anything is saved. */
export default function QuickBooksImportPage() {
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [taxClasses, setTaxClasses] = useState<TaxClass[]>([]);
  const [step, setStep] = useState<Kind>("vendors");
  const [done, setDone] = useState<Partial<Record<Kind, string>>>({});

  useEffect(() => {
    const s = getSession();
    if (!s || !isBackofficeRole(s.role)) {
      clearSession();
      router.replace("/login");
      return;
    }
    setSession(s);
    apiGet<Branch[]>("/branches").then(setBranches).catch(() => undefined);
    apiGet<TaxClass[]>("/tax-classes").then(setTaxClasses).catch(() => undefined);
  }, [router]);

  if (!session) return null;
  const current = STEPS.find((s) => s.kind === step)!;
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Nav session={session} />
      <PageHeader />
      <main className="mx-auto max-w-4xl space-y-4 p-4 sm:p-6">
        <h1 className="text-xl font-bold">Switch from QuickBooks POS</h1>
        <p className="text-sm text-secondary-500">
          Bring your suppliers, products with stock, and customers from QuickBooks Desktop Point of Sale. Do them in this order. Every file is checked first and nothing is saved until you press Import; an import saves all of its rows or none.
        </p>
        <details className="rounded-lg border border-border bg-surface p-4 text-sm">
          <summary className="cursor-pointer font-semibold">How to get the files out of QuickBooks POS</summary>
          <ol className="mt-2 list-decimal space-y-1 pl-5">
            <li>On the shop computer, open QuickBooks POS and the list you need (Vendor List, Item List or Customer List).</li>
            <li>Export it to Excel or CSV. In most versions this is under File → Utilities → Export, or Print/Export on the list. The menu names differ a little between versions.</li>
            <li>For the Item List, show the columns Item Number, Item Name, Attribute, Size, Department, UPC, Regular Price, Average Unit Cost, Tax Code and On-Hand Qty.</li>
            <li>If it opens in Excel, use File → Save As → <b>CSV (Comma delimited)</b>. Save it straight away: Excel can spoil long barcodes if you edit them.</li>
            <li>Upload each file below. If a column was not found, pick it from the list.</li>
          </ol>
        </details>
        <div className="flex flex-wrap gap-2">
          {STEPS.map((s) => (
            <button key={s.kind} onClick={() => setStep(s.kind)} className={step === s.kind ? button : ghost}>
              {s.title}{done[s.kind] ? " ✓" : ""}
            </button>
          ))}
        </div>
        {Object.values(done).map((m) => <p key={m} className="rounded-md bg-green-950 p-3 text-sm text-green-300">{m}</p>)}
        <Step key={step} kind={step} title={current.title} list={current.list} note={current.note} branches={branches} taxClasses={taxClasses}
          onDone={(m) => setDone((d) => ({ ...d, [step]: m }))} />
      </main>
    </div>
  );
}

function Step({ kind, title, list, note, branches, taxClasses, onDone }: {
  kind: Kind; title: string; list: string; note: string; branches: Branch[]; taxClasses: TaxClass[]; onDone: (message: string) => void;
}) {
  const [rows, setRows] = useState<Record<string, string>[] | null>(null);
  const [fileName, setFileName] = useState("");
  const [columns, setColumns] = useState<Record<string, string>>({});
  const [taxMap, setTaxMap] = useState<Record<string, string>>({});
  const [branchId, setBranchId] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [changed, setChanged] = useState(false);

  useEffect(() => { if (!branchId && branches[0]) setBranchId(branches[0].id); }, [branches, branchId]);

  function readFile(file: File) {
    setError(null); setResult(null); setRows(null); setColumns({}); setTaxMap({}); setFileName(file.name);
    if (file.size > 5 * 1024 * 1024) return setError("That file is bigger than 5 MB. Split it into smaller files.");
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: "greedy",
      transformHeader: (h) => h.replace(/^﻿/, "").trim(),
      complete: (parsed) => {
        if (parsed.data.length === 0) return setError("The file has no rows.");
        if (parsed.data.length > MAX_ROWS) return setError(`The file has ${parsed.data.length.toLocaleString()} rows; the most is ${MAX_ROWS.toLocaleString()}. Split it into smaller files.`);
        setRows(parsed.data);
        void send(parsed.data, true, {}, {});
      },
      error: () => setError("Could not read that file. Save it from Excel as CSV (Comma delimited) and try again."),
    });
  }

  async function send(data: Record<string, string>[], dryRun: boolean, cols = columns, taxes = taxMap) {
    setBusy(true); setError(null);
    try {
      const body = { rows: data, dryRun, columns: cols, ...(kind === "items" ? { taxMap: taxes, branchId: branchId || undefined } : {}) };
      const r = await apiPost<Result & { created?: Record<string, number> }>(`/imports/quickbooks-pos/${kind}`, body);
      if (dryRun) { setResult(r); setColumns(r.columns); setChanged(false); return; }
      const c = r.created ?? {};
      onDone(kind === "items"
        ? `Products: ${c.variants ?? 0} imported (${c.products ?? 0} products, ${c.categories ?? 0} new categories, opening stock for ${c.stockRows ?? 0}).`
        : kind === "customers" ? `Customers: ${c.customers ?? 0} imported.` : `Suppliers: ${c.suppliers ?? 0} imported.`);
      setRows(null); setResult(null); setFileName("");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not do that.");
    } finally {
      setBusy(false);
    }
  }

  const s = result?.summary as Record<string, never> | undefined;
  const unmappedTax = (result?.taxCodes ?? []).filter((c) => !(c in taxMap));
  const ready = result?.ok && !result.needsColumns && unmappedTax.length === 0 && !changed;

  return (
    <section className="space-y-4 rounded-lg border border-border bg-surface p-4">
      <h2 className="font-semibold">{title}: the {list}</h2>
      <p className="text-sm text-secondary-500">{note}</p>
      <label className="block text-sm">
        <span className="mr-2">Your {list} file (CSV)</span>
        <input type="file" accept=".csv,.txt,text/csv" onChange={(e) => e.target.files?.[0] && readFile(e.target.files[0])} className="text-sm" />
      </label>
      {fileName && rows && <p className="text-sm">{fileName}: {count(rows.length, "row")} read.</p>}
      {error && <p className="rounded-md bg-red-950 p-3 text-sm text-red-300">{error}</p>}

      {result && rows && (
        <>
          <div>
            <h3 className="text-sm font-semibold">Columns in your file</h3>
            {result.needsColumns && <p className="mt-1 text-sm text-red-300">Pick the columns for the name, item number and regular price, then check again.</p>}
            <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {result.fields.map((f) => (
                <label key={f} className="text-sm">
                  {LABELS[f] ?? f}
                  <select value={columns[f] ?? ""} onChange={(e) => { setColumns({ ...columns, [f]: e.target.value }); setChanged(true); }} className={select}>
                    <option value="">(none)</option>
                    {result.headers.map((h) => <option key={h} value={h}>{h}</option>)}
                  </select>
                </label>
              ))}
            </div>
          </div>

          {kind === "items" && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {branches.length > 1 && (
                <label className="text-sm">
                  Branch that holds this stock
                  <select value={branchId} onChange={(e) => { setBranchId(e.target.value); setChanged(true); }} className={select}>
                    {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                  </select>
                </label>
              )}
              {[...(result.taxCodes ?? []), ...Object.keys(taxMap).filter((c) => !(result.taxCodes ?? []).includes(c))].map((code) => (
                <label key={code} className="text-sm">
                  QuickBooks tax code &quot;{code}&quot; is
                  <select value={taxMap[code] ?? "?"} onChange={(e) => { setTaxMap({ ...taxMap, [code]: e.target.value }); setChanged(true); }} className={select}>
                    <option value="?" disabled>Choose a tax class</option>
                    <option value="">No tax class</option>
                    {taxClasses.map((t) => <option key={t.id} value={t.name}>{t.name}</option>)}
                  </select>
                </label>
              ))}
            </div>
          )}

          <button className={ghost} disabled={busy} onClick={() => void send(rows, true)}>{busy ? "Checking..." : "Check again"}</button>

          {s && result.ok && (
            <div className="rounded-md bg-green-950 p-3 text-sm text-green-300">
              <p className="font-semibold">The file is good. This is what will happen:</p>
              <ul className="mt-1 list-disc pl-5">
                {kind === "items" && <>
                  <li>{s.newProducts} new products, {s.newVariants} product options in all</li>
                  <li>{(s.newCategories as string[]).length ? `New categories: ${(s.newCategories as string[]).join(", ")}` : "No new categories"}</li>
                  <li>Opening stock for {s.openingStockRows} options</li>
                </>}
                {kind !== "items" && <li>{s.toCreate} to add, {s.skippedExisting} already here (skipped)</li>}
                {kind === "customers" && (s.balances as { count: number }).count > 0 && (
                  <li>{(s.balances as { count: number }).count} customers owe {ksh((s.balances as { cents: number }).cents)} in QuickBooks. Balances are not brought over: print the list from QuickBooks and collect them.</li>
                )}
                {kind === "customers" && (s.credits as { count: number }).count > 0 && (
                  <li>{(s.credits as { count: number }).count} customers have {ksh((s.credits as { cents: number }).cents)} of store credit in QuickBooks. It is not brought over: keep a list and honour it.</li>
                )}
              </ul>
            </div>
          )}
          {changed && <p className="text-sm text-secondary-500">You changed something. Press Check again before importing.</p>}
          {unmappedTax.length > 0 && <p className="text-sm text-red-300">Choose a tax class for every QuickBooks tax code above, then check again.</p>}

          <ProblemList title="Problems (fix these in the file or the columns, then check again)" items={result.errors} tone="error" />
          <ProblemList title="Notes (these rows are still imported)" items={result.warnings} tone="note" />

          {ready && (
            <button className={button} disabled={busy} onClick={() => void send(rows, false)}>
              {busy ? "Importing..." : `Import ${count(Number(kind === "items" ? s?.newVariants : s?.toCreate), kind === "items" ? "product" : kind === "customers" ? "customer" : "supplier")}`}
            </button>
          )}
        </>
      )}
    </section>
  );
}

function ProblemList({ title, items, tone }: { title: string; items: Problem[]; tone: "error" | "note" }) {
  if (items.length === 0) return null;
  return (
    <div className="space-y-1">
      <p className={`text-sm font-semibold ${tone === "error" ? "text-red-300" : "text-secondary-500"}`}>{title}: {items.length}</p>
      <div className="max-h-64 overflow-y-auto rounded-md border border-border">
        <table className="w-full text-sm">
          <thead className="sticky top-0 bg-surface text-left text-xs uppercase text-secondary-500">
            <tr><th className="p-2">Row</th>{tone === "error" && <th className="p-2">Column</th>}<th className="p-2">What</th></tr>
          </thead>
          <tbody>
            {items.slice(0, 200).map((e, i) => (
              <tr key={i} className="border-t border-border"><td className="p-2 font-mono">{e.row}</td>{tone === "error" && <td className="p-2">{e.field}</td>}<td className="p-2">{e.message}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
      {items.length > 200 && <p className="text-xs text-secondary-500">Showing the first 200 of {items.length}.</p>}
    </div>
  );
}
