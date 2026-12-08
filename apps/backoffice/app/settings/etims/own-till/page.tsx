"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { apiGet, apiPost, ApiError } from "../../../../lib/api";
import { getSession, clearSession, isBackofficeRole, type Session } from "../../../../lib/auth";
import { Nav } from "../../../../components/nav";
import { PageHeader } from "../../../../components/page-header";

interface Line {
  name: string;
  quantity: number;
  unitPrice: number;
  discount: number;
  total: number;
  tax: number;
  letter: string;
}
interface Order {
  orderNumber: string;
  soldAt: string;
  branchName: string;
  buyerName: string | null;
  buyerPhone: string;
  mpesaReceipt: string | null;
  refunded: number;
  lines: Line[];
  total: number;
  tax: number;
  kraInvoiceNo: string | null;
  kraInvoiceBy: string | null;
}
interface ListResult {
  on: boolean;
  waiting: number;
  orders: Order[];
}
interface SaveResult {
  saved: number;
  unchanged: number;
  problems: { orderNumber: string; reason: string }[];
}

const field = "w-full rounded-md border border-border bg-surface p-2 text-sm";
const primary = "rounded-md bg-primary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-700 disabled:opacity-50";
const ghost = "rounded-md border border-border px-3 py-2 text-sm hover:bg-secondary-500/10 disabled:opacity-50";
const money = (n: number) => n.toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const ORDER_COL = "Order number";
const KRA_COL = "KRA invoice number";

function downloadCsv(name: string, orders: Order[]) {
  const cell = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const rows = [
    [ORDER_COL, "Date", "Customer", "Phone", "M-Pesa receipt", "Item", "Quantity", "Price with VAT", "Discount", "Total", "VAT", "Tax type", KRA_COL],
    ...orders.flatMap((o) =>
      o.lines.map((l, i) => [o.orderNumber, new Date(o.soldAt).toLocaleString(), o.buyerName, o.buyerPhone, o.mpesaReceipt, l.name, l.quantity, money(l.unitPrice), money(l.discount), money(l.total), money(l.tax), l.letter, i === 0 ? o.kraInvoiceNo : ""]),
    ),
  ];
  const url = URL.createObjectURL(new Blob([rows.map((r) => r.map(cell).join(",")).join("\r\n")], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `online-orders-${name}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cur += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(cur);
      cur = "";
    }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cur);
      rows.push(row);
      row = [];
      cur = "";
    } else cur += c;
  }
  if (cur || row.length) rows.push([...row, cur]);
  return rows;
}

/** The KRA number for each order in a filled-in list: the first one typed on any of the order's rows. */
function numbersFrom(text: string) {
  const [head, ...rows] = parseCsv(text.replace(/^﻿/, ""));
  const find = (name: string) => (head ?? []).findIndex((h) => h.trim().toLowerCase() === name.toLowerCase());
  const o = find(ORDER_COL);
  const k = find(KRA_COL);
  if (o < 0 || k < 0) throw new Error(`The file needs a "${ORDER_COL}" column and a "${KRA_COL}" column. Use the list downloaded from this page.`);
  const by = new Map<string, string>();
  for (const r of rows) {
    const orderNumber = r[o]?.trim();
    const kraInvoiceNo = r[k]?.trim();
    if (orderNumber && kraInvoiceNo && !by.has(orderNumber)) by.set(orderNumber, kraInvoiceNo);
  }
  return [...by].map(([orderNumber, kraInvoiceNo]) => ({ orderNumber, kraInvoiceNo }));
}

/** Online orders to put through the shop's own till system, one eTIMS invoice each, and the KRA number each one got. */
export default function OwnTillPage() {
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);
  const [mode, setMode] = useState<"waiting" | "day">("waiting");
  const [day, setDay] = useState(today);
  const [data, setData] = useState<ListResult | null>(null);
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [problems, setProblems] = useState<SaveResult["problems"]>([]);

  useEffect(() => {
    const s = getSession();
    if (!s || !isBackofficeRole(s.role)) {
      clearSession();
      return void router.replace("/login");
    }
    setSession(s);
  }, [router]);

  const load = useCallback(async () => {
    try {
      setData(await apiGet<ListResult>(mode === "waiting" ? "/etims/own-till" : `/etims/own-till?day=${day}`));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not load the online orders.");
    }
  }, [mode, day]);
  useEffect(() => {
    if (session) void load();
  }, [session, load]);

  async function save(label: string, entries: { orderNumber: string; kraInvoiceNo: string }[]) {
    setBusy(label);
    setError(null);
    setNotice(null);
    setProblems([]);
    try {
      let total: SaveResult = { saved: 0, unchanged: 0, problems: [] };
      for (let i = 0; i < entries.length; i += 500) {
        const r = await apiPost<SaveResult>("/etims/own-till/numbers", { entries: entries.slice(i, i + 500) });
        total = { saved: total.saved + r.saved, unchanged: total.unchanged + r.unchanged, problems: [...total.problems, ...r.problems] };
      }
      setNotice(`Saved ${total.saved} KRA ${total.saved === 1 ? "number" : "numbers"}.${total.unchanged ? ` ${total.unchanged} already had the same number.` : ""}`);
      setProblems(total.problems);
      setTyped({});
      await load();
    } catch (e) {
      setError(e instanceof ApiError || e instanceof Error ? e.message : "Could not save.");
    } finally {
      setBusy(null);
    }
  }

  async function upload(file: File) {
    try {
      const entries = numbersFrom(await file.text());
      if (entries.length === 0) return setError(`No KRA numbers found. Type each order's number in the "${KRA_COL}" column, then upload the file again.`);
      await save("upload", entries);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not read that file.");
    }
  }

  if (!session) return null;
  const canCorrect = session.role === "OWNER" || session.role === "MANAGER";
  const canRecord = session.role !== "AUDITOR";
  const tab = (m: typeof mode, label: string) => (
    <button onClick={() => setMode(m)} className={`rounded-md px-3 py-2 text-sm ${mode === m ? "bg-primary-600 font-semibold text-white" : "border border-border"}`}>{label}</button>
  );

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Nav session={session} />
      <PageHeader />
      <main className="mx-auto max-w-3xl space-y-4 p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-xl font-bold">Online orders to report</h1>
          <Link href="/settings/etims" className={ghost}>eTIMS settings</Link>
        </div>
        <p className="text-sm text-secondary-500">
          Put each order through your own till as its own sale, with the prices and tax types shown, then save the KRA invoice number your
          till printed. You can also download the list, type the numbers into the last column, and upload it back.
        </p>
        <p className="text-xs text-secondary-500">Tax types: A exempt · B 16% · C zero-rated · D not VAT · E 8%.</p>
        {data && !data.on && (
          <p className="rounded-md border border-amber-500/40 bg-amber-500/10 p-2 text-sm text-amber-500">
            &quot;My other till system reports my online sales&quot; is off. Turn it on in <Link href="/settings/etims" className="underline">eTIMS settings</Link> to see what is waiting.
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2">
          {tab("waiting", `Waiting${data?.waiting ? ` (${data.waiting})` : ""}`)}
          {tab("day", "A day")}
          {mode === "day" && <input type="date" className={`${field} w-auto`} value={day} onChange={(e) => setDay(e.target.value)} />}
        </div>
        {error && <p className="rounded-md bg-red-950 p-3 text-sm text-red-300">{error}</p>}
        {notice && <p className="rounded-md bg-green-950 p-3 text-sm text-green-300">{notice}</p>}
        {problems.length > 0 && (
          <ul className="space-y-1 rounded-md bg-amber-500/10 p-3 text-sm text-amber-500">
            {problems.map((p) => <li key={p.orderNumber}><span className="font-mono">{p.orderNumber}</span>: {p.reason}</li>)}
          </ul>
        )}
        {data && data.orders.length > 0 && (
          <div className="flex flex-wrap gap-2">
            <button className={ghost} onClick={() => downloadCsv(mode === "waiting" ? `waiting-${today()}` : day, data.orders)}>Download the list (CSV)</button>
            {canRecord && (
              <label className={`${ghost} cursor-pointer`}>
                {busy === "upload" ? "Saving..." : "Upload the filled-in list"}
                <input type="file" accept=".csv,text/csv" className="hidden" disabled={busy !== null} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void upload(f); }} />
              </label>
            )}
          </div>
        )}
        {!data && !error && <p className="text-secondary-500">Loading...</p>}
        {data?.orders.length === 0 && <p className="text-secondary-500">{mode === "waiting" ? "Nothing waiting: every online order has its KRA number." : "No online sales that day."}</p>}
        <div className="space-y-3">
          {data?.orders.map((o) => {
            const value = typed[o.orderNumber] ?? "";
            const editable = canRecord && (!o.kraInvoiceNo || canCorrect);
            return (
              <div key={o.orderNumber} className="space-y-2 rounded-xl border border-border bg-surface p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-mono font-semibold">{o.orderNumber}</p>
                    <p className="text-xs text-secondary-500">{new Date(o.soldAt).toLocaleString()} · {o.branchName} · {o.buyerName || "Customer"} {o.buyerPhone}{o.mpesaReceipt ? ` · M-Pesa ${o.mpesaReceipt}` : ""}</p>
                  </div>
                  <p className="shrink-0 text-right font-mono text-sm">KES {money(o.total)}<span className="block text-xs text-secondary-500">VAT {money(o.tax)}</span></p>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="text-left text-xs text-secondary-500">
                      <tr><th className="py-1 pr-2">Item</th><th className="pr-2 text-right">Qty</th><th className="pr-2 text-right">Price with VAT</th><th className="pr-2 text-right">Discount</th><th className="pr-2 text-right">Total</th><th className="text-center">Tax</th></tr>
                    </thead>
                    <tbody>
                      {o.lines.map((l, i) => (
                        <tr key={i} className="border-t border-border">
                          <td className="py-1 pr-2">{l.name}</td>
                          <td className="pr-2 text-right font-mono">{l.quantity}</td>
                          <td className="pr-2 text-right font-mono">{money(l.unitPrice)}</td>
                          <td className="pr-2 text-right font-mono">{l.discount ? money(l.discount) : "-"}</td>
                          <td className="pr-2 text-right font-mono">{money(l.total)}</td>
                          <td className="text-center font-mono">{l.letter}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {o.refunded > 0 && <p className="text-xs text-amber-500">KES {money(o.refunded)} of this order was refunded: issue a credit note for it on your till too.</p>}
                {o.kraInvoiceNo && <p className="text-sm">KRA invoice <span className="font-mono font-semibold">{o.kraInvoiceNo}</span>{o.kraInvoiceBy ? ` · saved by ${o.kraInvoiceBy}` : ""}</p>}
                {editable && (
                  <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (value.trim()) void save(o.orderNumber, [{ orderNumber: o.orderNumber, kraInvoiceNo: value.trim() }]); }}>
                    <input className={field} placeholder={o.kraInvoiceNo ? "Correct the KRA invoice number" : "KRA invoice number from your till"} value={value} onChange={(e) => setTyped({ ...typed, [o.orderNumber]: e.target.value })} />
                    <button className={`${primary} shrink-0`} disabled={busy !== null || !value.trim()}>{busy === o.orderNumber ? "Saving..." : "Save"}</button>
                  </form>
                )}
              </div>
            );
          })}
        </div>
      </main>
    </div>
  );
}
