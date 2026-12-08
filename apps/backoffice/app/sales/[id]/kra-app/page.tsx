"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import QRCode from "qrcode";
import { apiGet, apiPost, ApiError } from "../../../../lib/api";
import { getSession } from "../../../../lib/auth";

interface Line {
  name: string;
  quantity: number;
  unitPrice: number;
  discount: number;
  total: number;
  tax: number;
  letter: "A" | "B" | "C" | "D" | "E";
}
interface Invoice {
  status: "WAITING" | "ISSUED";
  buyerPin: string | null;
  buyerName: string | null;
  kraInvoiceNo: string | null;
  issuedAt: string | null;
  issuedByName: string | null;
}
interface Data {
  sale: { id: string; clientId: string; createdAt: string; branchName: string; total: number; refunded: number };
  seller: { name: string; pin: string | null };
  customer: { name: string; phone: string | null; kraPin: string | null } | null;
  lines: Line[];
  total: number;
  tax: number;
  invoice: Invoice | null;
}

const ANDROID_APP_ID = "ke.go.kra.etims.app";
const PLAY_URL = `https://play.google.com/store/apps/details?id=${ANDROID_APP_ID}`;
/** Opens KRA's eTIMS app on Android, or its Play Store page when it is not installed. */
const OPEN_APP_URL = `intent://#Intent;package=${ANDROID_APP_ID};S.browser_fallback_url=${encodeURIComponent(PLAY_URL)};end`;
const APPLE_URL = "https://apps.apple.com/app/id6502436062";
const TAX: Record<Line["letter"], string> = {
  A: "A - Exempt",
  B: "B - VAT 16%",
  C: "C - Zero rated (0%)",
  D: "D - Non-VAT",
  E: "E - VAT 8%",
};
const ksh = (n: number) => n.toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pct = (l: Line) => {
  const gross = l.unitPrice * l.quantity;
  return gross > 0 ? String(Math.round((l.discount / gross) * 10000) / 100) : "0";
};
const field ="w-full rounded-md border border-border bg-background p-3 text-base";
const card = "space-y-3 rounded-xl border border-border bg-surface p-4";

/** 07.. / 01.. / +254.. to 254.., for a WhatsApp link. */
const intlPhone = (p: string | null) => {
  const d = (p ?? "").replace(/\D/g, "");
  if (/^0[17]\d{8}$/.test(d)) return `254${d.slice(1)}`;
  if (/^254[17]\d{8}$/.test(d)) return d;
  return null;
};

function Copy({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={() => void navigator.clipboard.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 1500); })}
      className="shrink-0 rounded-md border border-border px-3 py-1.5 text-xs font-semibold hover:bg-secondary-500/10"
    >
      {done ? "Copied" : "Copy"}
    </button>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 text-sm">
      <div className="min-w-0">
        <p className="text-xs text-secondary-500">{label}</p>
        <p className="break-words font-medium">{value}</p>
      </div>
      <Copy text={value} />
    </div>
  );
}

/** What to type into KRA's own eTIMS app or website for one sale, and the place to record the invoice number KRA gives. */
export default function KraAppInvoicePage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pin, setPin] = useState("");
  const [name, setName] = useState("");
  const [number, setNumber] = useState("");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const [android, setAndroid] = useState(false);
  const [qr, setQr] = useState<string | null>(null);

  async function load() {
    try {
      const d = await apiGet<Data>(`/etims/kra-app/by-sale/${params.id}`);
      setData(d);
      setPin(d.invoice?.buyerPin ?? d.customer?.kraPin ?? "");
      setName(d.invoice?.buyerName ?? d.customer?.name ?? "");
      setNumber(d.invoice?.kraInvoiceNo ?? "");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load the sale.");
    }
  }

  useEffect(() => {
    setAndroid(/android/i.test(navigator.userAgent));
    void QRCode.toDataURL(window.location.href, { margin: 1, width: 300, color: { dark: "#0f1f45", light: "#ffffff" } }).then(setQr);
    if (!getSession()) {
      try {
        sessionStorage.setItem("zaroda-return-path", window.location.pathname);
      } catch {
        /* private window */
      }
      router.replace("/login");
      return;
    }
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.id]);

  async function save() {
    setBusy(true);
    setError(null);
    setSaved(null);
    try {
      await apiPost(`/etims/kra-app/by-sale/${params.id}/issue`, {
        kraInvoiceNo: number,
        buyerPin: pin || undefined,
        buyerName: name || undefined,
      });
      setSaved("Saved. This sale now carries KRA's receipt number.");
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save.");
    } finally {
      setBusy(false);
    }
  }

  const inv = data?.invoice;
  const phone = intlPhone(data?.customer?.phone ?? null);
  const message =
    data && inv?.kraInvoiceNo
      ? `${data.seller.name}: your KRA eTIMS receipt for KES ${ksh(data.total)} is number ${inv.kraInvoiceNo}. Thank you.`
      : "";

  return (
    <div className="min-h-screen bg-background p-4 text-foreground">
      <main className="mx-auto max-w-lg space-y-4">
        <Link href={`/sales/${params.id}`} className="text-sm text-primary-600 hover:underline">&larr; Back to the sale</Link>
        <h1 className="text-xl font-bold">eTIMS invoice on KRA&apos;s app</h1>
        {error && <p className="rounded-md bg-red-950 p-3 text-sm text-red-300">{error}</p>}
        {!data && !error && <p className="text-secondary-500">Loading...</p>}

        {data && (
          <>
            <p className="text-sm text-secondary-500">
              {data.sale.branchName} · {new Date(data.sale.createdAt).toLocaleString()} · KES {ksh(data.sale.total)}
            </p>

            {inv?.status === "ISSUED" ? (
              <div className="rounded-xl border border-primary-600 bg-primary-600/10 p-4">
                <p className="text-sm text-secondary-500">eTIMS invoice issued</p>
                <p className="font-mono text-lg font-bold">{inv.kraInvoiceNo}</p>
                <p className="text-xs text-secondary-500">
                  {inv.issuedByName ? `By ${inv.issuedByName}, ` : ""}{inv.issuedAt ? new Date(inv.issuedAt).toLocaleString() : ""}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Copy text={message} />
                  {phone && (
                    <a href={`https://wa.me/${phone}?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer" className="rounded-md border border-border px-3 py-1.5 text-xs font-semibold hover:bg-secondary-500/10">WhatsApp the customer</a>
                  )}
                  {phone && (
                    <a href={`sms:+${phone}?body=${encodeURIComponent(message)}`} className="rounded-md border border-border px-3 py-1.5 text-xs font-semibold hover:bg-secondary-500/10">Text the customer</a>
                  )}
                </div>
              </div>
            ) : (
              <p className="rounded-md bg-amber-950 p-3 text-sm text-amber-200">
                {inv ? "The customer asked for an eTIMS invoice. " : ""}Issue it on KRA&apos;s app with the details below, then type KRA&apos;s receipt number at the bottom.
              </p>
            )}

            {data.sale.refunded > 0 && (
              <p className="rounded-md bg-red-950 p-3 text-sm text-red-300">
                KES {ksh(data.sale.refunded)} of this sale was refunded. On KRA&apos;s app, issue a credit note for the refund too.
              </p>
            )}

            <section className={card}>
              <h2 className="font-semibold">1. Open KRA eTIMS</h2>
              <p className="text-sm text-secondary-500">
                Open KRA&apos;s eTIMS phone app and sign in with the business&apos;s login
                {data.seller.pin ? ` (KRA PIN ${data.seller.pin})` : ""}.
              </p>
              {android ? (
                <a href={OPEN_APP_URL} className="block w-full rounded-md bg-primary-600 px-4 py-3 text-center font-semibold text-white hover:bg-primary-500">Open the eTIMS app</a>
              ) : (
                qr && (
                  <div className="flex items-center gap-4 rounded-lg border border-border p-3">
                    <img src={qr} alt="QR code to open this sale on your phone" className="h-32 w-32 shrink-0 rounded bg-white" />
                    <p className="text-sm text-secondary-500">
                      Working on a computer? Scan this with your Android phone&apos;s camera. This sale opens on the phone with an
                      <strong> Open the eTIMS app</strong> button. Sign in to ZARODA on the phone if it asks.
                    </p>
                  </div>
                )
              )}
              <ol className="list-decimal space-y-1 pl-5 text-sm text-secondary-500">
                <li>Tap <strong>Sales</strong>, then the green menu button, then <strong>Search Item</strong>.</li>
                <li>Pick each item below and type its <strong>Quantity</strong>. Use <strong>Discount (%)</strong> if shown.</li>
                <li>Type the customer&apos;s KRA PIN, tap <strong>Query</strong>, then <strong>Confirm</strong>.</li>
                <li>Green menu, <strong>Payment</strong>, choose Cash or Mobile wallet, <strong>Confirm</strong>.</li>
                <li>Tap <strong>Finished Print Journal</strong> or <strong>Send SMS</strong>. Note the receipt number (R#).</li>
              </ol>
              <p className="text-xs text-secondary-500">
                First time? Add each item once under Admin Menu, Item Management, using the tax type shown below.
              </p>
              <p className="text-xs text-secondary-500">No eTIMS app on this phone yet? Get it free from KRA:</p>
              <div className="flex flex-wrap gap-2">
                <a href={PLAY_URL} target="_blank" rel="noreferrer" className="rounded-md border border-border px-3 py-1.5 text-xs font-semibold hover:bg-secondary-500/10">Android (Play Store)</a>
                <a href={APPLE_URL} target="_blank" rel="noreferrer" className="rounded-md border border-border px-3 py-1.5 text-xs font-semibold hover:bg-secondary-500/10">iPhone (App Store)</a>
              </div>
            </section>

            <section className={card}>
              <h2 className="font-semibold">2. The customer</h2>
              <label className="block text-xs text-secondary-500">Customer&apos;s KRA PIN
                <input className={`${field} font-mono uppercase`} placeholder="P051234567X" value={pin} onChange={(e) => setPin(e.target.value.toUpperCase().replace(/\s/g, ""))} />
              </label>
              <label className="block text-xs text-secondary-500">Customer&apos;s name
                <input className={field} value={name} onChange={(e) => setName(e.target.value)} />
              </label>
              <div className="flex gap-2">
                {pin && <Copy text={pin} />}
                {name && <Copy text={name} />}
              </div>
            </section>

            <section className={card}>
              <h2 className="font-semibold">3. The items ({data.lines.length})</h2>
              <p className="text-xs text-secondary-500">Prices include VAT, as KRA&apos;s app asks for them.</p>
              {data.lines.map((l, i) => (
                <div key={i} className="space-y-2 rounded-lg border border-border p-3">
                  <Row label={`Item ${i + 1}`} value={l.name} />
                  <div className="grid grid-cols-2 gap-2">
                    <Row label="Quantity" value={String(l.quantity)} />
                    <Row label="Unit price" value={l.unitPrice.toFixed(2)} />
                  </div>
                  {l.discount > 0 && (
                    <div className="grid grid-cols-2 gap-2">
                      <Row label="Discount (%)" value={pct(l)} />
                      <Row label="Discount (KES)" value={l.discount.toFixed(2)} />
                    </div>
                  )}
                  <p className="text-sm"><span className="text-secondary-500">Tax type: </span><strong>{TAX[l.letter]}</strong></p>
                  <p className="text-sm"><span className="text-secondary-500">Line total: </span>KES {ksh(l.total)}</p>
                </div>
              ))}
              <div className="border-t border-border pt-3 text-sm">
                <p className="flex justify-between"><span className="text-secondary-500">VAT</span><span>KES {ksh(data.tax)}</span></p>
                <p className="flex justify-between text-base font-bold"><span>Total</span><span>KES {ksh(data.total)}</span></p>
                <p className="mt-1 text-xs text-secondary-500">KRA&apos;s total should match this. If it does not, check the quantities and tax types.</p>
              </div>
            </section>

            <section className={card}>
              <h2 className="font-semibold">4. KRA&apos;s receipt number</h2>
              <p className="text-sm text-secondary-500">Type the receipt number (R#) from KRA&apos;s app, or the invoice number from KRA&apos;s website.</p>
              <input className={`${field} font-mono uppercase`} placeholder="e.g. 12" value={number} onChange={(e) => setNumber(e.target.value.toUpperCase())} />
              {saved && <p className="text-sm text-primary-600">{saved}</p>}
              <button onClick={() => void save()} disabled={busy || number.trim().length < 1} className="w-full rounded-md bg-primary-600 px-4 py-3 font-semibold text-white hover:bg-primary-500 disabled:opacity-40">
                {busy ? "Saving..." : inv?.status === "ISSUED" ? "Change the number" : "Save the invoice number"}
              </button>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
