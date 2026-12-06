"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import QRCode from "qrcode";
import { Download, Printer } from "lucide-react";
import { apiGet, ApiError } from "../../../lib/api";
import { getSession, clearSession, isBackofficeRole, type Session } from "../../../lib/auth";
import { Nav } from "../../../components/nav";
import { PageHeader } from "../../../components/page-header";
import { Button, EmptyState, LoadingState } from "@zaroda/ui";

interface Portal {
  slug: string;
  displayName: string;
  enabled: boolean;
  joinEnabled: boolean;
}
interface Org {
  name: string;
  phone: string | null;
}

const STOREFRONT = (process.env.NEXT_PUBLIC_STOREFRONT_URL ?? "https://shop.zarodashop.com").replace(/\/+$/, "");
const NAVY = "#0f1f45";
const GOLD = "#d4af37";
const ORANGE = "#f5820a";

/**
 * A print-ready A4 poster for the shop door: schools scan the code, fill in the joining form and wait for approval. The form
 * checks the school's name, so a school already on the books is sent to sign in instead of joining twice.
 */
export default function SchoolPosterPage() {
  const router = useRouter();
  const [session, setSessionState] = useState<Session | null>(null);
  const [portal, setPortal] = useState<Portal | null>(null);
  const [org, setOrg] = useState<Org | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const s = getSession();
    if (!s || !isBackofficeRole(s.role)) {
      clearSession();
      router.replace("/login");
      return;
    }
    setSessionState(s);
    Promise.all([apiGet<Portal | null>("/school-supplier/portal"), apiGet<Org>("/organizations/me")])
      .then(([p, o]) => {
        setPortal(p);
        setOrg(o);
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : "Could not load your details."))
      .finally(() => setLoading(false));
  }, [router]);

  const joinUrl = portal?.enabled && portal.joinEnabled ? `${STOREFRONT}/schools/${portal.slug}/join` : null;

  useEffect(() => {
    if (!joinUrl) return setQr(null);
    let cancelled = false;
    void QRCode.toDataURL(joinUrl, { errorCorrectionLevel: "H", margin: 1, width: 1000, color: { dark: NAVY, light: "#ffffff" } }).then((url) => {
      if (!cancelled) setQr(url);
    });
    return () => {
      cancelled = true;
    };
  }, [joinUrl]);

  if (!session) return null;
  const isManager = session.role === "MANAGER" || session.role === "OWNER";
  const name = portal?.displayName ?? org?.name ?? "";

  return (
    <div className="min-h-screen bg-background text-foreground print:min-h-0 print:bg-white">
      <style>{`
        .poster-zoom { zoom: 0.4; }
        @media (min-width: 440px) { .poster-zoom { zoom: 0.5; } }
        @media (min-width: 640px) { .poster-zoom { zoom: 0.62; } }
        @page { size: A4; margin: 0; }
        @media print {
          html, body { background: #fff !important; }
          .poster-zoom { zoom: 1; }
          .poster-stage { padding: 0 !important; background: #fff !important; }
          footer, .fixed { display: none !important; }
          * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        }
      `}</style>
      <div className="print:hidden">
        <Nav session={session} />
        <PageHeader />
      </div>

      <main className="mx-auto max-w-4xl p-4 sm:p-6 print:max-w-none print:p-0">
        <div className="space-y-4 print:hidden">
          <Link href="/schools" className="text-sm text-primary-600 hover:underline">
            ← Schools
          </Link>
          <h1 className="text-xl font-bold">School joining poster</h1>
          <p className="text-sm text-secondary-500">
            Print this and pin it on your shop door or counter. A school&apos;s bursar or storekeeper scans the code, fills in the school&apos;s details and chooses a PIN.
            The school then waits under &quot;Asking to join&quot; on your Schools page until you approve it. If the school is already one of yours - under any spelling of
            its name - the form tells them to sign in instead, so no school is added twice.
          </p>
          {loading && <LoadingState label="Preparing your poster..." />}
          {error && <p className="text-sm text-error-600">{error}</p>}
          {!loading && !isManager && <EmptyState title="Owners and managers only" description="Ask your business owner or a manager to print the poster." />}
          {!loading && isManager && !joinUrl && (
            <EmptyState
              title="Switch on your joining link first"
              description="On the Schools page, set your ordering link, keep ordering switched on and switch on the joining link. Then come back to print the poster."
            />
          )}
          {!loading && isManager && qr && (
            <div className="flex flex-wrap gap-3">
              <Button onClick={() => window.print()}>
                <Printer size={16} className="mr-2" />
                Print or save as PDF
              </Button>
              <a href={qr} download={`${portal?.slug ?? "school"}-join-qr.png`} className="inline-flex items-center rounded-md border border-border px-4 py-2 text-sm font-medium hover:bg-secondary-500/5">
                <Download size={16} className="mr-2" />
                Download the QR code only
              </a>
            </div>
          )}
        </div>

        {isManager && qr && joinUrl && (
          <div className="poster-stage mt-6 flex justify-center bg-secondary-500/10 p-4 print:mt-0 print:block print:bg-white print:p-0">
            <div className="poster-zoom">
              <div
                style={{
                  width: "210mm",
                  height: "297mm",
                  background: "#ffffff",
                  color: NAVY,
                  fontFamily: "Arial, Helvetica, sans-serif",
                  display: "flex",
                  flexDirection: "column",
                  overflow: "hidden",
                  boxShadow: "0 4px 24px rgba(0,0,0,0.25)",
                }}
              >
                <div style={{ background: NAVY, padding: "9mm 14mm 7mm", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- fixed brand asset */}
                  <img src="/zaroda-logo-white.png" alt="Zaroda" style={{ height: "18mm", width: "auto" }} />
                  <div style={{ textAlign: "right", color: GOLD }}>
                    <div style={{ fontSize: "8.5mm", fontWeight: 800, letterSpacing: "0.6mm", lineHeight: 1 }}>SCHOOLS</div>
                    <div style={{ fontSize: "4.4mm", color: "#ffffff", marginTop: "2mm", fontWeight: 700 }}>Open an account with us</div>
                    <div style={{ fontSize: "3.8mm", color: "#cbd5e1", marginTop: "1mm" }}>Order · Deliver · Invoice · Statement</div>
                  </div>
                </div>
                <div style={{ height: "3mm", background: GOLD }} />

                <div style={{ textAlign: "center", padding: "7mm 14mm 0" }}>
                  <div style={{ fontSize: "4.6mm", letterSpacing: "1.4mm", fontWeight: 700, color: ORANGE }}>BURSARS · HEADS · STOREKEEPERS</div>
                  <div style={{ fontSize: "11.5mm", fontWeight: 800, lineHeight: 1.05, marginTop: "2.5mm" }}>Order your school</div>
                  <div style={{ fontSize: "11.5mm", fontWeight: 800, lineHeight: 1.05, color: GOLD }}>supplies on account</div>
                  <div style={{ fontSize: "4.6mm", marginTop: "4mm", color: "#334155", lineHeight: 1.35 }}>
                    Scan the code, fill in your school&apos;s details once, and order from your phone. Invoices, receipts and your statement are always there to see.
                  </div>
                </div>

                <div style={{ display: "flex", justifyContent: "center", padding: "6mm 0 0" }}>
                  <div style={{ background: NAVY, borderRadius: "6mm", padding: "5mm 9mm 5mm", textAlign: "center", color: "#ffffff", width: "106mm" }}>
                    <div style={{ color: GOLD, fontSize: "7.5mm", fontWeight: 800, letterSpacing: "0.6mm" }}>SCAN TO JOIN</div>
                    <div style={{ border: `2.5mm solid ${GOLD}`, borderRadius: "5mm", padding: "4mm", background: "#ffffff", margin: "3mm auto 0", width: "72mm" }}>
                      {/* eslint-disable-next-line @next/next/no-img-element -- generated data URL */}
                      <img src={qr} alt={`QR code to join ${name}`} style={{ width: "64mm", height: "64mm", display: "block" }} />
                    </div>
                    <div style={{ fontSize: "3.8mm", color: GOLD, marginTop: "3mm", fontWeight: 700 }}>Changanua kwa simu kufungua akaunti ya shule</div>
                  </div>
                </div>

                <div style={{ textAlign: "center", padding: "5mm 14mm 0" }}>
                  <div style={{ fontSize: name.length > 26 ? "7mm" : "10mm", fontWeight: 800, lineHeight: 1.05, wordBreak: "break-word" }}>{name}</div>
                  <div style={{ fontSize: "3.8mm", color: "#475569", marginTop: "1.5mm", wordBreak: "break-all" }}>
                    {[joinUrl.replace(/^https?:\/\//, ""), org?.phone ? `Call ${org.phone}` : null].filter(Boolean).join("   ·   ")}
                  </div>
                </div>

                <div style={{ display: "flex", gap: "5mm", padding: "5mm 12mm 0", marginTop: "auto" }}>
                  {[
                    ["1", "Scan", "Open your phone camera and scan the code"],
                    ["2", "Fill in", "Your school's name, contact person and a PIN"],
                    ["3", "Approved", "We check your school and set your credit terms"],
                    ["4", "Order", "Sign in with your phone and PIN"],
                  ].map(([n, title, text]) => (
                    <div key={n} style={{ flex: 1, textAlign: "center" }}>
                      <div style={{ width: "12mm", height: "12mm", borderRadius: "50%", background: NAVY, color: GOLD, fontSize: "6.5mm", fontWeight: 800, lineHeight: "12mm", margin: "0 auto" }}>{n}</div>
                      <div style={{ fontSize: "4.8mm", fontWeight: 800, marginTop: "2mm" }}>{title}</div>
                      <div style={{ fontSize: "3.5mm", color: "#475569", marginTop: "1mm" }}>{text}</div>
                    </div>
                  ))}
                </div>

                <div style={{ textAlign: "center", fontSize: "3.6mm", color: "#475569", padding: "4mm 14mm 0" }}>
                  Already ordering from us? Scan and choose &quot;Sign in&quot; - your school does not need to join again.
                </div>

                <div style={{ background: NAVY, color: "#cbd5e1", textAlign: "center", fontSize: "3.6mm", padding: "4mm 10mm", marginTop: "4mm" }}>
                  Powered by <strong style={{ color: "#ffffff" }}>ZARODA SOLUTIONS</strong> - Innovative. Reliable. Forward.
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
