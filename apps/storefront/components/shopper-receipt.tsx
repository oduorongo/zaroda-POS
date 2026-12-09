"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import { ApiError, orderApi, type OrderAccess } from "../lib/api";
import { displayPhone, formatQty, kes } from "../lib/format";
import { guestKeyFor } from "../lib/remember";
import type { ShopperReceipt } from "../lib/types";
import { useStore } from "./store-provider";

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString("en-KE", { timeZone: "Africa/Nairobi", dateStyle: "medium", timeStyle: "short" }) : "");

/** The shopper's receipt for a paid order, laid out for the printer or "save as PDF" from the phone's share menu. */
export default function ShopperReceiptView({ orderId, guestKey }: { orderId: string; guestKey?: string }) {
  const { ready, token } = useStore();
  const [savedKey, setSavedKey] = useState<string | null>(null);
  useEffect(() => setSavedKey(guestKeyFor(orderId)), [orderId]);
  const key = guestKey || savedKey;
  const access = useMemo<OrderAccess | null>(() => (key ? { kind: "guest", key } : token ? { kind: "buyer", token } : null), [key, token]);
  const [receipt, setReceipt] = useState<ShopperReceipt | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!access) return;
    orderApi(access)
      .receipt(orderId)
      .then(setReceipt)
      .catch((err) => setError(err instanceof ApiError ? err.message : "Could not load this receipt."));
  }, [access, orderId]);

  useEffect(() => {
    if (receipt?.kra?.qr) void QRCode.toDataURL(receipt.kra.qr, { margin: 1, width: 160 }).then(setQr);
  }, [receipt]);

  const back = `/orders/${orderId}${guestKey ? `?k=${encodeURIComponent(guestKey)}` : ""}`;
  if (!access) return <p className="text-secondary-600">{ready ? "Open this receipt from your order page." : "Loading..."}</p>;
  if (error) return <p className="text-error-600">{error}</p>;
  if (!receipt) return <p className="text-secondary-600">Loading receipt...</p>;

  const r = receipt;
  const refunded = r.status === "CANCELLED";
  return (
    <div className="mx-auto max-w-md print:max-w-none">
      <style>{`@media print { header, footer, nav { display: none !important; } body { background: #fff !important; } @page { margin: 10mm; } }`}</style>
      <div className="mb-4 flex items-center justify-between gap-2 print:hidden">
        <Link href={back} className="text-sm text-primary-600 hover:underline">
          Back to the order
        </Link>
        <button onClick={() => window.print()} className="rounded-md bg-primary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-700">
          Print / save as PDF
        </button>
      </div>

      <article className="space-y-4 rounded-lg border border-border bg-white p-5 text-sm text-black print:border-0 print:p-0">
        <div className="text-center">
          <h1 className="text-lg font-bold">{r.seller.name ?? r.shop.name}</h1>
          {r.seller.name && r.seller.name !== r.shop.name && <p>{r.shop.name}</p>}
          {r.seller.address && <p>{r.seller.address}</p>}
          {r.seller.phone && <p>Tel {displayPhone(r.seller.phone)}</p>}
          {r.seller.kraPin && <p>KRA PIN {r.seller.kraPin}</p>}
          <p className="mt-2 font-semibold tracking-wide">{refunded ? "RECEIPT - ORDER CANCELLED" : "RECEIPT"}</p>
        </div>

        <dl className="grid grid-cols-2 gap-x-3 gap-y-1">
          <dt className="text-gray-600">Order</dt>
          <dd className="text-right font-mono">{r.orderNumber}</dd>
          <dt className="text-gray-600">Paid</dt>
          <dd className="text-right">{when(r.paidAt)}</dd>
          {r.buyerName && (
            <>
              <dt className="text-gray-600">Customer</dt>
              <dd className="text-right">{r.buyerName}</dd>
            </>
          )}
          <dt className="text-gray-600">{r.fulfilmentType === "DELIVERY" ? "Delivery to" : r.fulfilmentType === "DINE_IN" ? "Table" : "Pickup"}</dt>
          <dd className="text-right">{r.fulfilmentType === "DELIVERY" ? r.deliveryAddress : r.fulfilmentType === "DINE_IN" ? r.tableLabel : "At the shop"}</dd>
        </dl>

        <table className="w-full border-y border-dashed border-gray-400">
          <tbody>
            {r.lines.map((l) => (
              <tr key={l.id} className="align-top">
                <td className="py-1.5 pr-2">
                  {l.productName}
                  <div className="text-xs text-gray-600">
                    {formatQty(l.quantity)} x {kes(l.unitPrice)}
                  </div>
                </td>
                <td className="py-1.5 text-right font-mono">{kes(l.lineTotal)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <dl className="space-y-1">
          {(r.convenienceFee > 0 || (r.tipAmount ?? 0) > 0) && (
            <div className="flex justify-between">
              <dt>Items</dt>
              <dd className="font-mono">{kes(r.amountDue - r.convenienceFee - (r.tipAmount ?? 0))}</dd>
            </div>
          )}
          {r.convenienceFee > 0 && (
            <div className="flex justify-between">
              <dt>Convenience fee</dt>
              <dd className="font-mono">{kes(r.convenienceFee)}</dd>
            </div>
          )}
          {(r.tipAmount ?? 0) > 0 && (
            <div className="flex justify-between">
              <dt>Tip</dt>
              <dd className="font-mono">{kes(r.tipAmount ?? 0)}</dd>
            </div>
          )}
          <div className="flex justify-between border-t border-gray-400 pt-1 text-base font-bold">
            <dt>Total paid</dt>
            <dd className="font-mono">{kes(r.amountDue)}</dd>
          </div>
          <div className="flex justify-between text-gray-700">
            <dt>{r.practice ? "Practice order" : "M-Pesa"}</dt>
            <dd className="font-mono">{r.practice ? "No money taken" : r.mpesaReceiptNumber}</dd>
          </div>
        </dl>

        {refunded && (
          <p className="rounded border border-gray-400 p-2">
            Cancelled {r.cancelledBy === "BUYER" ? "by you" : "by the shop"}
            {r.cancelledAt ? ` on ${when(r.cancelledAt)}` : ""}. The shop refunds {kes(r.amountDue)} to your M-Pesa.
          </p>
        )}

        {r.kra ? (
          <section className="break-inside-avoid space-y-1 border-t border-dashed border-gray-400 pt-3 text-center text-xs">
            <p className="font-semibold">KRA eTIMS</p>
            <p>CU invoice no. {r.kra.cuInvoiceNo}</p>
            {r.kra.signedAt && <p>{r.kra.signedAt}</p>}
            {qr && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={qr} alt="KRA receipt QR code" className="mx-auto h-32 w-32" />
            )}
          </section>
        ) : (
          !r.practice && <p className="text-center text-xs text-gray-600">Ask the shop for its KRA eTIMS invoice if you need one.</p>
        )}

        <p className="text-center text-xs text-gray-600">Bought on the Zaroda Marketplace. Thank you.</p>
      </article>
    </div>
  );
}
