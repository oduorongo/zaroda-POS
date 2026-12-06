"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Papa from "papaparse";
import { apiPost, ApiError } from "../../../lib/api";
import { getSession, clearSession, isBackofficeRole, type Session } from "../../../lib/auth";
import { downloadCsv, toCsv } from "../../../lib/csv";
import { Nav } from "../../../components/nav";
import { PageHeader } from "../../../components/page-header";

type Kind = "schools" | "suppliers";
type Row = Record<string, string>;
interface RowError {
  row: number;
  field: string;
  message: string;
}
interface Result {
  ok: boolean;
  errors: RowError[];
  summary: { rows: number; total: number; newSchools?: string[]; existingSchools?: string[]; newSuppliers?: string[]; existingSuppliers?: string[] };
  newSchoolPins?: { name: string; phone: string; pin: string }[];
}

const SETUP: Record<Kind, { title: string; endpoint: string; columns: string[]; required: string[]; template: string[][]; help: string }> = {
  schools: {
    title: "Schools that owe you",
    endpoint: "/school-supplier/opening-balances",
    columns: ["school", "phone", "contact", "email", "county", "invoice_number", "invoice_date", "due_date", "amount"],
    required: ["school", "amount"],
    template: [
      ["St. Mary's Girls Secondary School", "0712345678", "The bursar", "", "Kisumu", "881", "15/10/2026", "", "45000"],
      ["St. Mary's Girls Secondary School", "", "", "", "", "902", "02/11/2026", "", "12500.50"],
      ["Maseno Primary School", "0722000111", "Head teacher", "", "Kisumu", "", "", "", "8000"],
    ],
    help: "One row per unpaid invoice is best: it keeps how late each one is. One row per school with the total also works. A school already on your list - however its name is spelled - gets the balance; a new school needs the contact person's phone number, and gets a PIN to sign in with.",
  },
  suppliers: {
    title: "Suppliers you owe",
    endpoint: "/supplier-bills/opening",
    columns: ["supplier", "phone", "bill_number", "bill_date", "due_date", "amount"],
    required: ["supplier", "amount"],
    template: [
      ["Uriri Books Ltd", "0733111222", "UB-4410", "01/11/2026", "", "20000"],
      ["Kenya Paper Mills", "", "", "", "", "7500"],
    ],
    help: "One row per unpaid bill, or one per supplier with the total. A supplier already on your list (\"Ltd\" or \"Limited\") gets the bill; any other is added. A bill with no number is numbered OPENING-1, OPENING-2...",
  },
};

const SCHOOL_TYPES = ["SCHOOL_SUPPLIER", "UNIFORM_MAKER"];
const kes = (n: number) => `KES ${n.toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const kenyaDay = (offsetDays = 0) => new Date(Date.now() + 3 * 3_600_000 + offsetDays * 86_400_000).toISOString().slice(0, 10);
const cell = "w-full min-w-[7rem] rounded border border-border bg-surface px-2 py-1 text-sm";
const button = "rounded-md bg-primary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-700 disabled:opacity-50";
const ghost = "rounded-md border border-border px-3 py-2 text-sm hover:bg-secondary-500/10 disabled:opacity-50";

/**
 * Past records for a business starting on Zaroda: what schools owed it, and what it owed its suppliers, on the day it started.
 * Upload a CSV or type the rows; everything is checked first (nothing saved), then saved in one go. They are owed and paid like
 * any invoice or bill, but are not sales or purchases. A mistake is voided, never edited.
 */
export default function OpeningBalancesPage() {
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);
  const [kind, setKind] = useState<Kind>("schools");
  const [asOf, setAsOf] = useState(kenyaDay(-1));
  const [rows, setRows] = useState<Row[]>([]);
  const [result, setResult] = useState<Result | null>(null);
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<Result | null>(null);

  useEffect(() => {
    const s = getSession();
    if (!s || !isBackofficeRole(s.role)) {
      clearSession();
      router.replace("/login");
      return;
    }
    setSession(s);
    if (!SCHOOL_TYPES.includes(s.industryType) || new URLSearchParams(window.location.search).get("kind") === "suppliers") setKind("suppliers");
  }, [router]);

  const setup = SETUP[kind];
  const blank = (): Row => Object.fromEntries(setup.columns.map((c) => [c, ""]));

  function changed(next: Row[]) {
    setRows(next);
    setResult(null);
    setChecked(false);
  }

  function switchKind(k: Kind) {
    setKind(k);
    setRows([]);
    setResult(null);
    setChecked(false);
    setDone(null);
    setError(null);
  }

  function readFile(file: File) {
    setError(null);
    setDone(null);
    if (file.size > 2 * 1024 * 1024) return setError("That file is bigger than 2 MB. Split it into smaller files.");
    Papa.parse<Row>(file, {
      header: true,
      skipEmptyLines: "greedy",
      transformHeader: (h) => h.trim().toLowerCase().replace(/^﻿/, "").replace(/\s+/g, "_"),
      complete: (parsed) => {
        const missing = setup.required.filter((c) => !(parsed.meta.fields ?? []).includes(c));
        if (missing.length > 0) return setError(`The file is missing the column${missing.length === 1 ? "" : "s"}: ${missing.join(", ")}. Use the template.`);
        if (parsed.data.length === 0) return setError("The file has no rows.");
        if (parsed.data.length > 2000) return setError("The most is 2,000 rows at a time. Split the file.");
        changed(parsed.data.map((r) => ({ ...blank(), ...r })));
      },
      error: () => setError("Could not read that file. Is it a CSV? In Excel use File > Save As > CSV."),
    });
  }

  async function send(dryRun: boolean) {
    setBusy(true);
    setError(null);
    try {
      const filled = rows.filter((r) => Object.values(r).some((v) => v.trim()));
      const r = await apiPost<Result>(setup.endpoint, { asOf, dryRun, rows: filled });
      if (filled.length !== rows.length) setRows(filled);
      setResult(r);
      setChecked(dryRun && r.ok);
      if (!dryRun && r.ok) {
        setDone(r);
        setRows([]);
        setResult(null);
        setChecked(false);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not do that. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!session) return null;
  if (session.role !== "OWNER" && session.role !== "MANAGER")
    return (
      <div className="min-h-screen bg-background text-foreground">
        <Nav session={session} />
        <PageHeader />
        <p className="p-6 text-sm text-secondary-500">Only owners and managers can bring in past balances.</p>
      </div>
    );

  const errorsByRow = new Map<number, RowError[]>();
  for (const e of result?.errors ?? []) errorsByRow.set(e.row, [...(errorsByRow.get(e.row) ?? []), e]);
  const s = result?.summary;
  const newOnes = s?.newSchools ?? s?.newSuppliers ?? [];
  const existing = s?.existingSchools ?? s?.existingSuppliers ?? [];

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Nav session={session} />
      <PageHeader />
      <main className="mx-auto max-w-6xl space-y-5 p-4 sm:p-6">
        <Link href={kind === "schools" ? "/schools" : "/supplier-bills"} className="text-sm text-primary-600 hover:underline">
          ← {kind === "schools" ? "Schools" : "Supplier bills"}
        </Link>
        <div>
          <h1 className="text-xl font-bold">Bring in past balances</h1>
          <p className="mt-1 text-sm text-secondary-500">
            Starting on Zaroda with money already owed? Bring in what {SCHOOL_TYPES.includes(session.industryType) ? "each school owed you and " : ""}what you owed each supplier on the day you started. They then show on
            statements, ageing and what is due, and are paid like any invoice or bill - but they are not counted as sales or purchases. Enter everything after that day
            in Zaroda as usual.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {(Object.keys(SETUP) as Kind[]).filter((k) => k === "suppliers" || SCHOOL_TYPES.includes(session.industryType)).map((k) => (
            <button key={k} type="button" onClick={() => switchKind(k)} className={k === kind ? button : ghost}>
              {SETUP[k].title}
            </button>
          ))}
        </div>

        {done && (
          <div className="space-y-3 rounded-lg border border-success-600 bg-success-50 p-4 text-sm text-success-900">
            <p className="font-semibold">
              Brought in {done.summary.rows} {kind === "schools" ? "invoice" : "bill"}
              {done.summary.rows === 1 ? "" : "s"} worth {kes(done.summary.total)}.
            </p>
            {done.newSchoolPins && done.newSchoolPins.length > 0 && (
              <>
                <p>
                  Give each new school its sign-in. <strong>These PINs are shown only now</strong>; if one is lost, use &quot;New PIN&quot; on the school.
                </p>
                <table className="w-full max-w-xl text-left">
                  <thead>
                    <tr>
                      <th className="py-1">School</th>
                      <th>Phone</th>
                      <th>PIN</th>
                    </tr>
                  </thead>
                  <tbody>
                    {done.newSchoolPins.map((p) => (
                      <tr key={p.phone} className="border-t border-success-600/30">
                        <td className="py-1">{p.name}</td>
                        <td className="font-mono">{p.phone.replace(/^254/, "0")}</td>
                        <td className="font-mono font-bold">{p.pin}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <button
                  type="button"
                  className={ghost}
                  onClick={() => downloadCsv("school-pins.csv", toCsv(["school", "phone", "pin"], done.newSchoolPins!.map((p) => [p.name, p.phone.replace(/^254/, "0"), p.pin])))}
                >
                  Download the PINs
                </button>
              </>
            )}
            <p>
              <Link href={kind === "schools" ? "/school-money" : "/supplier-bills"} className="font-semibold text-primary-600 hover:underline">
                See them in {kind === "schools" ? "Invoices & payments" : "Supplier bills"}
              </Link>
            </p>
          </div>
        )}

        <section className="space-y-4 rounded-lg border border-border bg-surface p-4">
          <p className="text-sm text-secondary-500">{setup.help}</p>
          <div className="flex flex-wrap items-end gap-4">
            <label className="text-sm">
              Balances as at (the last day before you started on Zaroda)
              <input type="date" max={kenyaDay()} value={asOf} onChange={(e) => (setAsOf(e.target.value), setResult(null), setChecked(false))} className="mt-1 block rounded-md border border-border bg-background p-2" />
            </label>
            <label className={`${ghost} cursor-pointer`}>
              Upload a CSV file
              <input type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => (e.target.files?.[0] && readFile(e.target.files[0]), (e.target.value = ""))} />
            </label>
            <button type="button" className={ghost} onClick={() => downloadCsv(`${kind}-opening-balances-template.csv`, toCsv(setup.columns, setup.template))}>
              Download the template
            </button>
            <button type="button" className={ghost} onClick={() => changed([...rows, blank()])}>
              Type a row
            </button>
          </div>
          <p className="text-xs text-secondary-500">Dates as 31/12/2026 or 2026-12-31. A row with no invoice or bill date is dated on the &quot;as at&quot; day; with no due date it is due after the usual credit days.</p>

          {error && <p className="rounded-md bg-error-50 p-3 text-sm text-error-900">{error}</p>}

          {rows.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="text-xs text-secondary-500">
                    <th className="p-1">Row</th>
                    {setup.columns.map((c) => (
                      <th key={c} className="p-1">
                        {c.replace(/_/g, " ")}
                        {setup.required.includes(c) ? " *" : ""}
                      </th>
                    ))}
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => {
                    const problems = errorsByRow.get(i + 2) ?? [];
                    return (
                      <tr key={i} className={`align-top ${problems.length ? "bg-error-50" : ""}`}>
                        <td className="p-1 text-xs text-secondary-500">{i + 2}</td>
                        {setup.columns.map((c) => {
                          const bad = problems.find((p) => p.field === c);
                          return (
                            <td key={c} className="p-1">
                              <input
                                value={r[c] ?? ""}
                                onChange={(e) => changed(rows.map((x, j) => (j === i ? { ...x, [c]: e.target.value } : x)))}
                                className={`${cell} ${c === "school" || c === "supplier" ? "min-w-[14rem]" : ""} ${bad ? "border-error-600" : ""}`}
                                aria-label={`${c} row ${i + 2}`}
                              />
                              {bad && <span className="mt-0.5 block text-xs text-error-700">{bad.message}</span>}
                            </td>
                          );
                        })}
                        <td className="p-1">
                          <button type="button" className="text-xs text-error-600 hover:underline" onClick={() => changed(rows.filter((_, j) => j !== i))}>
                            Remove
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {result && !result.ok && (
            <p className="rounded-md bg-error-50 p-3 text-sm text-error-900">
              {result.errors.length} problem{result.errors.length === 1 ? "" : "s"} to fix (in red above). Nothing has been saved.
            </p>
          )}
          {checked && s && (
            <div className="rounded-md border border-border bg-background p-3 text-sm">
              <p className="font-semibold">
                Ready: {s.rows} {kind === "schools" ? "invoice" : "bill"}
                {s.rows === 1 ? "" : "s"} worth {kes(s.total)}.
              </p>
              {existing.length > 0 && <p className="mt-1">Added to {kind === "schools" ? "schools" : "suppliers"} already on your list: {existing.join(", ")}</p>}
              {newOnes.length > 0 && <p className="mt-1">New {kind === "schools" ? "schools" : "suppliers"} to be added: {newOnes.join(", ")}</p>}
            </div>
          )}

          {rows.length > 0 && (
            <div className="flex flex-wrap gap-2">
              <button type="button" className={ghost} disabled={busy} onClick={() => void send(true)}>
                {busy && !checked ? "Checking..." : "Check"}
              </button>
              <button type="button" className={button} disabled={busy || !checked} onClick={() => void send(false)}>
                {busy && checked ? "Saving..." : "Bring them in"}
              </button>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
