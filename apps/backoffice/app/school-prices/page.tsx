"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Papa from "papaparse";
import { apiGet, apiPut, ApiError } from "../../lib/api";
import { downloadCsv, toCsv } from "../../lib/csv";
import { getSession, clearSession, isBackofficeRole, type Session } from "../../lib/auth";
import { Nav } from "../../components/nav";
import { PageHeader } from "../../components/page-header";

interface Row {
  variantId: string;
  title: string;
  sku: string;
  category: string | null;
  price: number;
  schoolPrice: number | null;
  wholesalePrice: number | null;
  onSchoolList: boolean;
  cost: number | null;
  taxRate: number;
}
interface Edit {
  onSchoolList: boolean;
  schoolPrice: string; // "" = the normal price
  price?: number; // a new counter price
  wholesale?: string; // a new wholesale price, "" = the normal price
}

const field = "rounded-md border border-border bg-surface p-1.5 text-sm";
const ghost = "rounded-md border border-border px-3 py-1.5 text-sm hover:bg-secondary-500/10 disabled:opacity-50";
const PAGE = 500;
const COLS = { code: "Code", product: "Product", category: "Category", vat: "VAT", counter: "Counter price", school: "School price", onList: "On school list", wholesale: "Wholesale price" };
const amount = (text: string | undefined) => {
  const t = (text ?? "").replace(/,/g, "").trim();
  return t === "" ? null : /^\d+(\.\d{1,2})?$/.test(t) ? Number(t) : NaN;
};

/** Which products schools can order, and what they pay. Anything left blank uses the normal price. */
export default function SchoolPricesPage() {
  const router = useRouter();
  const [session, setSessionState] = useState<Session | null>(null);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [edits, setEdits] = useState<Record<string, Edit>>({});
  const [search, setSearch] = useState("");
  const [onlyListed, setOnlyListed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [raise, setRaise] = useState("");
  const [lower, setLower] = useState(true);
  const [problems, setProblems] = useState<string[]>([]);

  const canEdit = session?.role === "OWNER" || session?.role === "MANAGER";

  const load = useCallback(async () => {
    try {
      setRows(await apiGet<Row[]>("/school-supplier/price-list"));
      setEdits({});
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load your products.");
    }
  }, []);

  useEffect(() => {
    const s = getSession();
    if (!s) {
      router.replace("/login");
      return;
    }
    if (!isBackofficeRole(s.role)) {
      clearSession();
      router.replace("/login");
      return;
    }
    setSessionState(s);
  }, [router]);

  useEffect(() => {
    if (session) void load();
  }, [session, load]);

  const current = (r: Row): Edit => edits[r.variantId] ?? { onSchoolList: r.onSchoolList, schoolPrice: r.schoolPrice === null ? "" : String(r.schoolPrice) };
  const counter = (r: Row) => current(r).price ?? r.price;
  const change = (r: Row, patch: Partial<Edit>) => setEdits((e) => ({ ...e, [r.variantId]: { ...current(r), ...patch } }));

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (rows ?? []).filter((r) => (!q || r.title.toLowerCase().includes(q) || r.sku.toLowerCase().includes(q) || (r.category ?? "").toLowerCase().includes(q)) && (!onlyListed || current(r).onSchoolList));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, search, onlyListed, edits]);

  const dirty = Object.keys(edits).length;
  const listedCount = (rows ?? []).filter((r) => current(r).onSchoolList).length;

  async function save() {
    if (!rows) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const entries = Object.entries(edits).map(([variantId, e]) => ({
        variantId,
        onSchoolList: e.onSchoolList,
        schoolPrice: e.schoolPrice.trim() === "" ? null : Number(e.schoolPrice),
        ...(e.price !== undefined ? { price: e.price } : {}),
        ...(e.wholesale !== undefined ? { wholesalePrice: e.wholesale.trim() === "" ? null : Number(e.wholesale) } : {}),
      }));
      for (let i = 0; i < entries.length; i += 400) await apiPut("/school-supplier/price-list", { entries: entries.slice(i, i + 400) });
      setNotice(`Saved ${entries.length} ${entries.length === 1 ? "change" : "changes"}.`);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save.");
    } finally {
      setBusy(false);
    }
  }

  function listAllShown() {
    for (const r of shown.slice(0, PAGE)) if (!current(r).onSchoolList) change(r, { onSchoolList: true });
  }

  /** The prices as they are now become the school prices (and go on the list); the counter prices can move down or up by a percentage. */
  function keepAsSchoolPrices() {
    const pct = raise.trim() === "" ? 0 : Number(raise);
    if (!(pct >= 0 && pct <= (lower ? 99 : 500))) return setError("Type the percentage as a number, like 10, or leave it empty.");
    setError(null);
    setProblems([]);
    setEdits((all) => {
      const next = { ...all };
      for (const r of shown) {
        const now = counter(r);
        next[r.variantId] = { onSchoolList: true, schoolPrice: String(now), ...(pct ? { price: Math.round(now * (1 + (lower ? -pct : pct) / 100)) } : {}), ...(next[r.variantId]?.wholesale !== undefined ? { wholesale: next[r.variantId].wholesale } : {}) };
      }
      return next;
    });
    setNotice(`${shown.length} ${shown.length === 1 ? "product now has its" : "products now have their"} school price${pct ? `, and counter prices ${pct}% ${lower ? "lower" : "higher"} (to the shilling)` : ""}. Check them, then tap Save changes.`);
  }

  function download() {
    const out = shown.map((r) => {
      const c = current(r);
      return [r.sku, r.title, r.category ?? "", r.taxRate ? `${Math.round(r.taxRate * 100)}%` : "", counter(r).toFixed(2), c.schoolPrice, c.onSchoolList ? "Yes" : "No", c.wholesale ?? (r.wholesalePrice === null ? "" : r.wholesalePrice.toFixed(2))];
    });
    downloadCsv("school-price-list.csv", toCsv(Object.values(COLS), out));
  }

  /** Reads the filled-in list back: matched by code, it fills in the changes for checking before they are saved. */
  function upload(file: File) {
    setError(null);
    setNotice(null);
    setProblems([]);
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: true,
      transformHeader: (h) => h.replace(/^\uFEFF/, "").trim().toLowerCase(),
      complete: (parsed) => {
        const has = (name: string) => (parsed.meta.fields ?? []).includes(name.toLowerCase());
        if (!has(COLS.code) || (!has(COLS.school) && !has(COLS.counter) && !has(COLS.wholesale)))
          return setError(`The file needs a "${COLS.code}" column and a "${COLS.school}" or "${COLS.counter}" column. Download the list from this page, fill it in, and save it as CSV.`);
        const bySku = new Map((rows ?? []).map((r) => [r.sku.trim().toLowerCase(), r]));
        const found: string[] = [];
        const next: Record<string, Edit> = {};
        let changed = 0;
        parsed.data.forEach((line, i) => {
          const code = (line[COLS.code.toLowerCase()] ?? "").replace(/^'/, "").trim();
          if (!code) return;
          const r = bySku.get(code.toLowerCase());
          if (!r) return void found.push(`Row ${i + 2}: no product has the code ${code}.`);
          const school = has(COLS.school) ? amount(line[COLS.school.toLowerCase()]) : undefined;
          const price = has(COLS.counter) ? amount(line[COLS.counter.toLowerCase()]) : undefined;
          const wholesale = has(COLS.wholesale) ? amount(line[COLS.wholesale.toLowerCase()]) : undefined;
          if (Number.isNaN(school) || Number.isNaN(price) || Number.isNaN(wholesale)) return void found.push(`Row ${i + 2} (${code}): a price is not a number like 150 or 149.50.`);
          const onListText = (line[COLS.onList.toLowerCase()] ?? "").trim().toLowerCase();
          const was = current(r);
          const edit: Edit = {
            onSchoolList: onListText ? ["yes", "y", "true", "1"].includes(onListText) : school !== undefined && school !== null ? true : was.onSchoolList,
            schoolPrice: school === undefined ? was.schoolPrice : school === null ? "" : String(school),
            ...(price !== undefined && price !== null && price !== r.price ? { price } : {}),
            ...(wholesale !== undefined && wholesale !== r.wholesalePrice ? { wholesale: wholesale === null ? "" : String(wholesale) } : {}),
          };
          if (edit.onSchoolList !== r.onSchoolList || edit.schoolPrice !== (r.schoolPrice === null ? "" : String(r.schoolPrice)) || edit.price !== undefined || edit.wholesale !== undefined) {
            next[r.variantId] = edit;
            changed++;
          }
        });
        setEdits((all) => ({ ...all, ...next }));
        setProblems(found);
        setNotice(changed ? `${changed} ${changed === 1 ? "product" : "products"} changed from the file. Check them, then tap Save changes.` : "Nothing in the file is different from what is saved.");
      },
      error: () => setError("Could not read that file. Save it as CSV and try again."),
    });
  }

  if (!session) return null;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Nav session={session} />
      <PageHeader />
      <main className="mx-auto max-w-4xl space-y-4 p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-xl font-bold">School price list</h1>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
            <Link href="/schools" className="text-primary-600 hover:underline">Schools</Link>
            <Link href="/school-orders" className="text-primary-600 hover:underline">School orders</Link>
          </div>
        </div>
        <p className="text-sm text-secondary-500">
          Tick the products schools may order. A school price left empty means schools pay your counter price. Prices are before VAT. Schools only see this list after they sign in.
        </p>

        {canEdit && dirty > 0 && (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-surface p-3">
            <span className="text-sm text-secondary-500">{`${dirty} unsaved ${dirty === 1 ? "change" : "changes"}.`}</span>
            <button disabled={busy} onClick={() => void save()} className="rounded-md bg-primary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-700 disabled:opacity-50">
              {busy ? "Saving..." : "Save changes"}
            </button>
          </div>
        )}
        {error && <p className="rounded-md bg-red-950 p-3 text-sm text-red-300">{error}</p>}
        {notice && <p className="rounded-md bg-green-950 p-3 text-sm text-green-300">{notice}</p>}
        {problems.length > 0 && (
          <ul className="space-y-1 rounded-md bg-amber-500/10 p-3 text-sm text-amber-500">
            {problems.slice(0, 50).map((p) => <li key={p}>{p}</li>)}
            {problems.length > 50 && <li>...and {problems.length - 50} more.</li>}
          </ul>
        )}

        {canEdit && rows && rows.length > 0 && (
          <div className="grid gap-3 sm:grid-cols-2">
            <section className="space-y-2 rounded-lg border border-border bg-surface p-3">
              <h2 className="text-sm font-semibold">Your prices are school prices?</h2>
              <p className="text-xs text-secondary-500">If the prices you brought in are what schools pay, keep them as school prices in one go. Your counter (walk-in) prices can go down or up by a percentage at the same time. Nothing changes until you tap the button below, check the prices, then tap <strong>Save changes</strong> at the top or bottom.</p>
              <label className="block text-xs text-secondary-500">
                Counter prices
                <select value={lower ? "lower" : "higher"} onChange={(e) => setLower(e.target.value === "lower")} className={`${field} mt-1 w-full`}>
                  <option value="lower">Lower than school prices</option>
                  <option value="higher">Higher than school prices</option>
                </select>
              </label>
              <label className="block text-xs text-secondary-500">
                By (%), optional
                <input type="number" min={0} max={lower ? 99 : 500} step="0.5" value={raise} onChange={(e) => setRaise(e.target.value)} placeholder="e.g. 10" className={`${field} mt-1 w-full`} />
              </label>
              <button onClick={keepAsSchoolPrices} disabled={shown.length === 0} className={ghost}>
                Keep {search || onlyListed ? `the ${shown.length} shown` : `all ${shown.length}`} as school prices
              </button>
            </section>
            <section className="space-y-2 rounded-lg border border-border bg-surface p-3">
              <h2 className="text-sm font-semibold">A different price for each item?</h2>
              <p className="text-xs text-secondary-500">Download the list, type each school price (and any new counter or wholesale price) in Excel, save it as CSV, and upload it. You see the changes before you save. The wholesale price is for your wholesale customers (Customers); schools never see it.</p>
              <div className="flex flex-wrap gap-2">
                <button onClick={download} disabled={shown.length === 0} className={ghost}>Download the list (CSV)</button>
                <label className={`${ghost} cursor-pointer`}>
                  Upload the filled-in list
                  <input type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) upload(f); }} />
                </label>
              </div>
            </section>
          </div>
        )}

        <div className="flex flex-wrap items-end gap-3">
          <label className="min-w-0 flex-1 basis-48 text-sm">
            Find a product
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name, code or category" className={`${field} mt-1 w-full`} />
          </label>
          <label className="flex items-center gap-2 pb-2 text-sm">
            <input type="checkbox" checked={onlyListed} onChange={(e) => setOnlyListed(e.target.checked)} />
            Only the ones on the list ({listedCount})
          </label>
          {canEdit && (
            <button onClick={listAllShown} className={ghost}>
              Put all shown on the list
            </button>
          )}
        </div>

        {!rows && !error && <p className="text-sm text-secondary-500">Loading...</p>}
        {rows && rows.length === 0 && <p className="rounded-lg border border-border bg-surface p-4 text-sm text-secondary-500">You have no products yet. Add them on the Products screen first.</p>}

        {shown.length > 0 && (
          <div className="rounded-lg border border-border bg-surface">
            <div className="hidden grid-cols-[3rem_1fr_7rem_8rem_3rem] gap-2 p-2 text-left text-xs uppercase text-secondary-500 sm:grid">
              <span>On list</span>
              <span>Product</span>
              <span className="text-right">Counter price</span>
              <span className="text-right">School price</span>
              <span className="text-right">VAT</span>
            </div>
            {shown.slice(0, PAGE).map((r) => {
              const c = current(r);
              return (
                <div key={r.variantId} className={`grid grid-cols-[2rem_1fr] gap-x-2 gap-y-2 border-t border-border p-2 text-sm sm:grid-cols-[3rem_1fr_7rem_8rem_3rem] sm:items-center ${edits[r.variantId] ? "bg-primary-600/5" : ""}`}>
                  <input type="checkbox" aria-label={`${r.title} on the school list`} disabled={!canEdit} checked={c.onSchoolList} onChange={(e) => change(r, { onSchoolList: e.target.checked })} className="mt-1 sm:mt-0" />
                  <div className="min-w-0">
                    {r.title}
                    <span className="block text-xs text-secondary-500">
                      {r.sku}
                      {r.category ? ` · ${r.category}` : ""}
                      {r.taxRate ? <span className="sm:hidden"> · VAT {Math.round(r.taxRate * 100)}%</span> : null}
                    </span>
                  </div>
                  <div className="col-start-2 flex items-center justify-between gap-2 sm:col-start-auto sm:block sm:text-right">
                    <span className="text-xs text-secondary-500 sm:hidden">Counter</span>
                    <span className="font-mono">
                      {counter(r).toFixed(2)}
                      {c.price !== undefined && <span className="block text-xs text-secondary-500 line-through">{r.price.toFixed(2)}</span>}
                    </span>
                  </div>
                  <label className="col-start-2 flex items-center justify-between gap-2 sm:col-start-auto sm:block">
                    <span className="text-xs text-secondary-500 sm:hidden">School</span>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      disabled={!canEdit}
                      value={c.schoolPrice}
                      onChange={(e) => change(r, { schoolPrice: e.target.value })}
                      placeholder={counter(r).toFixed(2)}
                      className={`${field} w-32 text-right sm:w-full`}
                    />
                  </label>
                  <span className="hidden text-right text-xs text-secondary-500 sm:block">{r.taxRate ? `${Math.round(r.taxRate * 100)}%` : "-"}</span>
                </div>
              );
            })}
          </div>
        )}
        {shown.length > PAGE && <p className="text-xs text-secondary-500">Showing the first {PAGE} of {shown.length}. Search to narrow it down.</p>}

        {canEdit && (
          <div className="sticky bottom-3 mr-16 flex items-center justify-between gap-3 rounded-lg border border-border bg-surface p-3 shadow-lg sm:mr-0">
            <span className="text-sm text-secondary-500">{dirty === 0 ? "No changes yet." : `${dirty} unsaved ${dirty === 1 ? "change" : "changes"}.`}</span>
            <button disabled={busy || dirty === 0} onClick={() => void save()} className="rounded-md bg-primary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-700 disabled:opacity-50">
              {busy ? "Saving..." : "Save changes"}
            </button>
          </div>
        )}
      </main>
    </div>
  );
}
