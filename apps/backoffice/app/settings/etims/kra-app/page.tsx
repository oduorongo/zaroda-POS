"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { apiGet, ApiError } from "../../../../lib/api";
import { getSession, clearSession, isBackofficeRole, type Session } from "../../../../lib/auth";
import { Nav } from "../../../../components/nav";
import { PageHeader } from "../../../../components/page-header";

interface Row {
  status: "WAITING" | "ISSUED";
  buyerPin: string | null;
  buyerName: string | null;
  kraInvoiceNo: string | null;
  issuedAt: string | null;
  issuedByName: string | null;
  requestedAt: string;
  saleId: string | null;
  total: number | null;
  soldAt: string | null;
  branchName: string | null;
}

/** Sales whose customer asked for an eTIMS invoice, to issue on KRA's own app, and those already issued. */
export default function KraAppListPage() {
  const router = useRouter();
  const [session, setSessionState] = useState<Session | null>(null);
  const [status, setStatus] = useState<"WAITING" | "ISSUED">("WAITING");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const s = getSession();
    if (!s || !isBackofficeRole(s.role)) {
      clearSession();
      router.replace("/login");
      return;
    }
    setSessionState(s);
  }, [router]);

  useEffect(() => {
    if (!session) return;
    setRows(null);
    apiGet<Row[]>(`/etims/kra-app?status=${status}`)
      .then(setRows)
      .catch((err) => setError(err instanceof ApiError ? err.message : "Could not load."));
  }, [session, status]);

  if (!session) return null;
  const tab = (s: typeof status, label: string) => (
    <button onClick={() => setStatus(s)} className={`rounded-md px-3 py-2 text-sm ${status === s ? "bg-primary-600 font-semibold text-white" : "border border-border"}`}>{label}</button>
  );

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Nav session={session} />
      <PageHeader />
      <main className="mx-auto max-w-3xl space-y-4 p-4 sm:p-6">
        <h1 className="text-xl font-bold">eTIMS invoices on KRA&apos;s app</h1>
        <p className="text-sm text-secondary-500">Customers who asked for an eTIMS invoice. Open one, issue it on KRA&apos;s eTIMS app or website, and save KRA&apos;s invoice number.</p>
        <div className="flex gap-2">{tab("WAITING", "Waiting")}{tab("ISSUED", "Issued")}</div>
        {error && <p className="rounded-md bg-red-950 p-3 text-sm text-red-300">{error}</p>}
        {!rows && !error && <p className="text-secondary-500">Loading...</p>}
        {rows?.length === 0 && <p className="text-secondary-500">{status === "WAITING" ? "Nothing waiting." : "None issued yet."}</p>}
        <div className="space-y-2">
          {rows?.map((r, i) => {
            const body = (
              <>
                <div className="min-w-0">
                  <p className="font-semibold">{r.buyerName || "Customer"}{r.buyerPin ? ` · ${r.buyerPin}` : ""}</p>
                  <p className="text-xs text-secondary-500">
                    {r.saleId
                      ? `${r.branchName ?? ""} · ${r.soldAt ? new Date(r.soldAt).toLocaleString() : ""}`
                      : "The sale is still uploading from the till. It shows here once it arrives."}
                  </p>
                  {r.status === "ISSUED" && <p className="font-mono text-xs">KRA {r.kraInvoiceNo}{r.issuedByName ? ` · ${r.issuedByName}` : ""}</p>}
                </div>
                {r.total !== null && <p className="shrink-0 font-mono text-sm">KES {r.total.toFixed(2)}</p>}
              </>
            );
            const cls = "flex items-center justify-between gap-3 rounded-lg border border-border bg-surface p-3";
            return r.saleId ? (
              <Link key={i} href={`/sales/${r.saleId}/kra-app`} className={`${cls} hover:border-primary-600`}>{body}</Link>
            ) : (
              <div key={i} className={`${cls} opacity-70`}>{body}</div>
            );
          })}
        </div>
      </main>
    </div>
  );
}
