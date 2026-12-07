"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { apiGet, apiPost, ApiError } from "../../../lib/api";
import { getSession, clearSession, isBackofficeRole, type Session } from "../../../lib/auth";

interface Receipt {
  id: string;
  receiptNumber: string;
  createdAt: string;
  deliveryNote: string | null;
  notes: string | null;
  branch: { name: string };
  supplier: { name: string } | null;
  purchaseOrder: { id: string; reference: string | null } | null;
  bills: { id: string; billNumber: string; total: number; status: string }[];
  lines: { id: string; sku: string; name: string; quantityAccepted: number; quantityDamaged: number; damagedNote: string | null; unitCost: number | null; value: number | null }[];
}

const kes = (n: number) => `KES ${n.toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** One goods-received note on a plain white page for the printer (or "save as PDF"). */
export default function GoodsReceiptPage() {
  const router = useRouter();
  const { id } = useParams<{ id: string }>();
  const [r, setR] = useState<Receipt | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const s = getSession();
    if (!s) return void router.replace("/login");
    if (!isBackofficeRole(s.role)) {
      clearSession();
      return void router.replace("/login");
    }
    setSession(s);
    apiGet<Receipt>(`/goods-receipts/${id}`).then(setR).catch((e) => setError(e instanceof ApiError ? e.message : "Could not load this note."));
  }, [id, router]);

  const canBill = !!r && (session?.role === "MANAGER" || session?.role === "OWNER") && !r.bills.some((b) => b.status !== "VOID");
  const total = r && r.lines.every((l) => l.value !== null) ? r.lines.reduce((s, l) => s + (l.value ?? 0), 0) : null;
  return (
    <div className="min-h-screen bg-white p-6 text-black print:min-h-0 print:p-0">
      <style>{`@media print { body > footer { display: none !important; } @page { margin: 12mm; } }`}</style>
      <div className="mx-auto max-w-3xl">
        <div className="mb-4 flex justify-between print:hidden">
          <Link href="/goods-receipts" className="text-sm text-blue-700 hover:underline">&larr; All goods received</Link>
          <button onClick={() => window.print()} className="rounded-md bg-blue-700 px-3 py-2 text-sm text-white">Print / save as PDF</button>
        </div>
        {error && <p className="text-red-700">{error}</p>}
        {notice && <p className="mb-4 rounded border border-green-600 bg-green-50 p-3 text-sm text-green-800 print:hidden">{notice}</p>}
        {r && canBill && (
          <RecordBill
            receipt={r}
            total={total}
            onDone={(next, message) => {
              setNotice(message);
              setR(next);
            }}
          />
        )}
        {r && (
          <div className="rounded border border-gray-400 p-6">
            <div className="flex items-start justify-between border-b border-gray-400 pb-3">
              <div>
                <p className="text-lg font-bold uppercase">Goods received note</p>
                <p className="font-mono text-sm">{r.receiptNumber}</p>
              </div>
              <div className="text-right text-sm">
                <p>{new Date(r.createdAt).toLocaleString()}</p>
                <p>{r.branch.name}</p>
              </div>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-4 text-sm">
              <div>
                <p className="text-xs uppercase text-gray-500">Supplier</p>
                <p className="font-semibold">{r.supplier?.name ?? "—"}</p>
                {r.deliveryNote && <p>Delivery note / invoice: {r.deliveryNote}</p>}
              </div>
              <div>
                {r.purchaseOrder && <p>Against order {r.purchaseOrder.reference ?? r.purchaseOrder.id.slice(0, 8)}</p>}
                {r.bills[0] && <p>Bill {r.bills[0].billNumber}: {kes(r.bills[0].total)}</p>}
              </div>
            </div>
            <table className="mt-4 w-full text-sm">
              <thead>
                <tr className="border-b border-gray-400 text-left text-xs uppercase text-gray-600">
                  <th className="py-1">Item</th>
                  <th className="py-1 text-right">Received</th>
                  <th className="py-1 text-right">Damaged</th>
                  <th className="py-1 text-right">Price</th>
                  <th className="py-1 text-right">Value</th>
                </tr>
              </thead>
              <tbody>
                {r.lines.map((l) => (
                  <tr key={l.id} className="border-b border-gray-200">
                    <td className="py-1">
                      {l.name} <span className="text-gray-500">({l.sku})</span>
                      {l.damagedNote && <span className="block text-xs text-gray-600">Damaged: {l.damagedNote}</span>}
                    </td>
                    <td className="py-1 text-right">{l.quantityAccepted}</td>
                    <td className="py-1 text-right">{l.quantityDamaged || ""}</td>
                    <td className="py-1 text-right">{l.unitCost === null ? "—" : l.unitCost.toLocaleString("en-KE", { minimumFractionDigits: 2 })}</td>
                    <td className="py-1 text-right">{l.value === null ? "—" : l.value.toLocaleString("en-KE", { minimumFractionDigits: 2 })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {total !== null && <p className="mt-3 text-right text-base font-bold">Total accepted: {kes(total)}</p>}
            {r.notes && <p className="mt-3 text-sm text-gray-700">{r.notes}</p>}
            <div className="mt-10 grid grid-cols-2 gap-8 text-sm">
              <div className="border-t border-gray-500 pt-1">Received by</div>
              <div className="border-t border-gray-500 pt-1">Supplier&apos;s representative</div>
            </div>
            <div className="mt-8 border-t border-gray-300 pt-3 text-center text-[10px] italic text-gray-500">
              <p>Powered by ZARODA SOLUTIONS</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

interface Supplier {
  id: string;
  name: string;
}

/** The bill for a delivery saved without one, linked to the receipt so the stock is not counted twice in the books. */
function RecordBill({ receipt, total, onDone }: { receipt: Receipt; total: number | null; onDone: (r: Receipt, message: string) => void }) {
  const [open, setOpen] = useState(false);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [f, setF] = useState({ supplierId: "", billNumber: receipt.deliveryNote ?? "", billDate: "", total: "", taxAmount: "", kraInvoiceNo: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF((x) => ({ ...x, [k]: e.target.value }));

  useEffect(() => {
    if (open && !receipt.supplier) apiGet<Supplier[]>("/suppliers").then(setSuppliers).catch(() => setSuppliers([]));
  }, [open, receipt.supplier]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await apiPost<{ receipt: Receipt; bill: { billNumber: string; total: number; dueDate: string } }>(`/goods-receipts/${receipt.id}/bill`, {
        supplierId: receipt.supplier ? undefined : f.supplierId || undefined,
        billNumber: f.billNumber.trim() || undefined,
        billDate: f.billDate || undefined,
        total: total === null && f.total ? Number(f.total) : undefined,
        taxAmount: f.taxAmount ? Number(f.taxAmount) : undefined,
        kraInvoiceNo: f.kraInvoiceNo.trim() || undefined,
      });
      onDone(res.receipt, `Bill ${res.bill.billNumber} of ${kes(res.bill.total)} recorded. It is due ${res.bill.dueDate} and shows under Supplier bills.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not record the bill.");
    } finally {
      setBusy(false);
    }
  }

  const input = "w-full rounded border border-gray-400 p-2 text-sm";
  return (
    <div className="mb-4 rounded border border-amber-500 bg-amber-50 p-4 text-sm print:hidden">
      <p className="font-semibold">No bill has been recorded for this delivery yet.</p>
      <p className="mt-1 text-gray-700">Record what you now owe the supplier here, not on Supplier bills: a bill linked to this delivery keeps the stock from being counted twice in your books.</p>
      {!open ? (
        <button onClick={() => setOpen(true)} className="mt-3 rounded-md bg-blue-700 px-3 py-2 text-white">
          Record the bill for this delivery
        </button>
      ) : (
        <form onSubmit={save} className="mt-3 grid gap-3 sm:grid-cols-2">
          {!receipt.supplier && (
            <label className="sm:col-span-2">
              Supplier who sent this delivery
              <select required value={f.supplierId} onChange={set("supplierId")} className={input}>
                <option value="">Choose the supplier</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            Supplier invoice number
            <input value={f.billNumber} onChange={set("billNumber")} maxLength={60} placeholder={`${receipt.receiptNumber} if empty`} className={input} />
          </label>
          <label>
            Invoice date
            <input type="date" value={f.billDate} onChange={set("billDate")} className={input} />
          </label>
          {total === null ? (
            <label>
              Invoice total (KES)
              <input type="number" required min={0.01} step="0.01" value={f.total} onChange={set("total")} className={input} />
              <span className="text-xs text-gray-600">A line has no price, so enter the total on the supplier&apos;s invoice.</span>
            </label>
          ) : (
            <p className="self-end">
              Bill total: <strong>{kes(total)}</strong> <span className="text-xs text-gray-600">(the good stock at the prices received)</span>
            </p>
          )}
          <label>
            VAT on the invoice (KES, optional)
            <input type="number" min={0} step="0.01" value={f.taxAmount} onChange={set("taxAmount")} className={input} />
          </label>
          {Number(f.taxAmount) > 0 && (
            <label>
              eTIMS invoice number (needed to claim the VAT)
              <input value={f.kraInvoiceNo} onChange={set("kraInvoiceNo")} maxLength={40} className={input} />
            </label>
          )}
          {error && <p className="text-red-700 sm:col-span-2">{error}</p>}
          <div className="flex gap-2 sm:col-span-2">
            <button type="submit" disabled={busy} className="rounded-md bg-blue-700 px-3 py-2 text-white disabled:opacity-50">
              {busy ? "Saving..." : "Record the bill"}
            </button>
            <button type="button" onClick={() => setOpen(false)} className="rounded-md border border-gray-400 px-3 py-2">
              Cancel
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
