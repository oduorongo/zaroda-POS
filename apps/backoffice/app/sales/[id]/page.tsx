"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { apiGet, apiPost, ApiError } from "../../../lib/api";
import { getSession, clearSession, decodeOrgUserId, isBackofficeRole, type Session } from "../../../lib/auth";
import { Nav } from "../../../components/nav";
import { PageHeader } from "../../../components/page-header";

interface SaleLineItem {
  id: string;
  variantId: string;
  quantity: number;
  unitPrice: string;
  taxAmount: string;
}

interface SalePayment {
  id: string;
  method: string;
  amount: string;
}

interface SaleDiscount {
  id: string;
  type: string;
  value: string;
  approvedById: string;
}

interface Refund {
  id: string;
  amount: string;
  reason: string;
  approvedById: string;
  createdAt: string;
}

interface Sale {
  id: string;
  status: string;
  total: string;
  createdAt: string;
  lineItems: SaleLineItem[];
  payments: SalePayment[];
  discounts: SaleDiscount[];
  refunds: Refund[];
}

interface KraDoc {
  id: string;
  kind: "SALE" | "CREDIT_NOTE";
  status: "PENDING" | "SENT" | "REJECTED" | "MANUAL";
  invcNo: number | null;
  curRcptNo: number | null;
  rcptSign: string | null;
  lastError: string | null;
}

interface OrgUser {
  id: string;
  role: string;
  user: { fullName: string };
}

const APPROVER_ROLES = ["SUPERVISOR", "MANAGER", "OWNER"];

export default function SaleDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [session, setSessionState] = useState<Session | null>(null);
  const [sale, setSale] = useState<Sale | null>(null);
  const [orgUsers, setOrgUsers] = useState<OrgUser[]>([]);
  const [kra, setKra] = useState<KraDoc[]>([]);
  const [kraApp, setKraApp] = useState<{ status: string; kraInvoiceNo: string | null } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [refundAmount, setRefundAmount] = useState("");
  const [refundReason, setRefundReason] = useState("");
  const [refundApproverId, setRefundApproverId] = useState("");
  const [refundApproverPin, setRefundApproverPin] = useState("");
  const [refundBusy, setRefundBusy] = useState(false);
  const [refundError, setRefundError] = useState<string | null>(null);

  const approvers = useMemo(() => orgUsers.filter((u) => APPROVER_ROLES.includes(u.role)), [orgUsers]);
  // Approving your own refund needs no PIN (you signed in); naming someone else needs theirs.
  const needsApproverPin = !!refundApproverId && refundApproverId !== (session ? decodeOrgUserId(session.accessToken) : null);

  async function load() {
    try {
      const [saleResult, orgUsersResult] = await Promise.all([
        apiGet<Sale>(`/sales/${params.id}`),
        apiGet<OrgUser[]>("/org-users"),
      ]);
      setSale(saleResult);
      setOrgUsers(orgUsersResult);
      // what was sent to KRA for this sale; not everyone may see it, and a business that does not use eTIMS has none
      setKra(await apiGet<KraDoc[]>(`/etims/documents/by-sale/${params.id}`).catch(() => []));
      // invoices issued by hand on KRA's own app, when the business works that way
      const mode = await apiGet<{ on: boolean }>("/etims/kra-app/status").catch(() => ({ on: false }));
      if (mode.on) {
        const k = await apiGet<{ invoice: { status: string; kraInvoiceNo: string | null } | null }>(`/etims/kra-app/by-sale/${params.id}`).catch(() => null);
        setKraApp(k ? (k.invoice ?? { status: "NONE", kraInvoiceNo: null }) : null);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load sale.");
    }
  }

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
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router, params.id]);

  const refundedTotal = useMemo(
    () => (sale ? sale.refunds.reduce((sum, r) => sum + Number(r.amount), 0) : 0),
    [sale],
  );
  const remainingRefundable = sale ? Math.max(0, Number(sale.total) - refundedTotal) : 0;

  async function submitRefund() {
    if (!sale) return;
    const amount = Number(refundAmount);
    if (!Number.isFinite(amount) || amount <= 0 || !refundReason.trim() || !refundApproverId) return;

    setRefundBusy(true);
    setRefundError(null);
    try {
      await apiPost(`/sales/${sale.id}/refunds`, {
        clientId: crypto.randomUUID(),
        amount,
        reason: refundReason.trim(),
        approvedById: refundApproverId,
        ...(needsApproverPin ? { approverPin: refundApproverPin } : {}),
      });
      setRefundApproverPin("");
      setRefundAmount("");
      setRefundReason("");
      setRefundApproverId("");
      await load();
    } catch (err) {
      setRefundError(err instanceof ApiError ? err.message : "Refund failed.");
    } finally {
      setRefundBusy(false);
    }
  }

  if (!session) return null;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Nav session={session} />
      <PageHeader />
      <main className="mx-auto max-w-3xl p-6">
        <button onClick={() => router.push("/sales")} className="mb-4 text-primary-400 hover:underline">
          &larr; Sales
        </button>
        {error && <p className="mb-4 rounded-md bg-red-950 p-3 text-sm text-red-300">{error}</p>}
        {!sale && !error && <p className="text-secondary-500">Loading...</p>}
        {sale && (
          <>
            <h1 className="text-xl font-bold">Sale {sale.id}</h1>
            <p className="mt-1 text-sm text-secondary-500">
              {new Date(sale.createdAt).toLocaleString()} · {sale.status}
            </p>

            <section className="mt-6 rounded-lg border border-border">
              <h2 className="border-b border-border bg-surface p-3 font-semibold">Line items</h2>
              <table className="w-full text-left text-sm">
                <tbody>
                  {sale.lineItems.map((li) => (
                    <tr key={li.id} className="border-b border-border last:border-b-0">
                      <td className="p-3">{li.variantId}</td>
                      <td className="p-3 text-right">{li.quantity}</td>
                      <td className="p-3 text-right font-mono">{Number(li.unitPrice).toFixed(2)}</td>
                      <td className="p-3 text-right font-mono text-secondary-500">+{Number(li.taxAmount).toFixed(2)} tax</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            {kra.length > 0 && (
              <section className="mt-4 rounded-lg border border-border p-3">
                <h2 className="font-semibold">KRA eTIMS</h2>
                {kra.map((d) => (
                  <p key={d.id} className="mt-1 text-sm">
                    {d.kind === "SALE" ? "Sale" : "Credit note"}:{" "}
                    {d.status === "SENT"
                      ? `sent to KRA${d.invcNo ? ` (invoice ${d.invcNo}${d.curRcptNo ? `, receipt ${d.curRcptNo}` : ""})` : ""}`
                      : d.status === "PENDING"
                        ? `waiting to be sent${d.lastError ? ` - ${d.lastError}` : ""}`
                        : d.status === "REJECTED"
                          ? `refused by KRA - ${d.lastError ?? "see Sales sent to KRA"}`
                          : `${d.lastError ?? "has to be done by hand on the KRA portal"}`}
                  </p>
                ))}
                {kra.some((d) => d.status === "SENT") && (
                  <p className="mt-2 flex gap-4 text-sm">
                    <Link href={`/sales/${params.id}/kra-receipt`} className="text-primary-600 hover:underline">KRA receipt</Link>
                    <Link href={`/sales/${params.id}/kra-receipt?copy=1`} className="text-primary-600 hover:underline">Print a copy</Link>
                  </p>
                )}
              </section>
            )}

            {kraApp && (
              <section className="mt-4 rounded-lg border border-border p-3">
                <h2 className="font-semibold">eTIMS invoice (KRA&apos;s app)</h2>
                <p className="mt-1 text-sm">
                  {kraApp.status === "ISSUED"
                    ? `Issued: KRA invoice ${kraApp.kraInvoiceNo}`
                    : kraApp.status === "WAITING"
                      ? "The customer asked for one. Not issued yet."
                      : "None asked for."}
                </p>
                <Link href={`/sales/${params.id}/kra-app`} className="mt-2 inline-block text-sm text-primary-600 hover:underline">
                  {kraApp.status === "ISSUED" ? "See or share it" : "Issue it on KRA's app"}
                </Link>
              </section>
            )}

            <section className="mt-4 rounded-lg border border-border p-3">
              <h2 className="font-semibold">Payments</h2>
              {sale.payments.map((p) => (
                <p key={p.id} className="mt-1 text-sm">
                  {p.method}: KES {Number(p.amount).toFixed(2)}
                </p>
              ))}
            </section>

            {sale.discounts.length > 0 && (
              <section className="mt-4 rounded-lg border border-border p-3">
                <h2 className="font-semibold">Discounts</h2>
                {sale.discounts.map((d) => (
                  <p key={d.id} className="mt-1 text-sm">
                    {d.type === "PERCENT" ? `${d.value}%` : `KES ${Number(d.value).toFixed(2)}`} - approved by{" "}
                    {orgUsers.find((u) => u.id === d.approvedById)?.user.fullName ?? d.approvedById}
                  </p>
                ))}
              </section>
            )}

            <section className="mt-4 rounded-lg border border-border p-3">
              <h2 className="font-semibold">Refunds</h2>
              {sale.refunds.length === 0 && <p className="mt-1 text-sm text-secondary-500">None yet.</p>}
              {sale.refunds.map((r) => (
                <p key={r.id} className="mt-1 text-sm">
                  KES {Number(r.amount).toFixed(2)} - {r.reason} ({new Date(r.createdAt).toLocaleString()})
                </p>
              ))}

              {remainingRefundable > 0 ? (
                <div className="mt-4 space-y-2 border-t border-border pt-3">
                  <p className="text-xs text-secondary-500">Remaining refundable: KES {remainingRefundable.toFixed(2)}</p>
                  <input
                    type="number"
                    max={remainingRefundable}
                    placeholder="Amount"
                    value={refundAmount}
                    onChange={(e) => setRefundAmount(e.target.value)}
                    className="w-full rounded-md border border-border bg-background p-2 text-sm"
                  />
                  <input
                    placeholder="Reason"
                    value={refundReason}
                    onChange={(e) => setRefundReason(e.target.value)}
                    className="w-full rounded-md border border-border bg-background p-2 text-sm"
                  />
                  <select
                    value={refundApproverId}
                    onChange={(e) => {
                      setRefundApproverId(e.target.value);
                      setRefundApproverPin("");
                    }}
                    className="w-full rounded-md border border-border bg-background p-2 text-sm"
                  >
                    <option value="">Approved by...</option>
                    {approvers.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.user.fullName} ({a.role})
                      </option>
                    ))}
                  </select>
                  {needsApproverPin && (
                    <input
                      type="password"
                      inputMode="numeric"
                      autoComplete="off"
                      maxLength={8}
                      placeholder="Approver's PIN"
                      value={refundApproverPin}
                      onChange={(e) => setRefundApproverPin(e.target.value.replace(/\D/g, ""))}
                      className="w-full rounded-md border border-border bg-background p-2 text-sm"
                    />
                  )}
                  {refundError && <p className="text-sm text-red-400">{refundError}</p>}
                  <button
                    onClick={() => void submitRefund()}
                    disabled={
                      refundBusy ||
                      !Number.isFinite(Number(refundAmount)) ||
                      Number(refundAmount) <= 0 ||
                      !refundReason.trim() ||
                      !refundApproverId ||
                      (needsApproverPin && refundApproverPin.length < 4)
                    }
                    className="rounded-md bg-primary-600 px-4 py-2 text-sm font-semibold hover:bg-primary-500 disabled:opacity-40"
                  >
                    {refundBusy ? "Refunding..." : "Issue refund"}
                  </button>
                </div>
              ) : (
                <p className="mt-3 text-sm text-secondary-500">Fully refunded.</p>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
