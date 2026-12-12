"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiGet, apiPost, ApiError } from "../../lib/api";
import { getSession, clearSession, isBackofficeRole, type Session } from "../../lib/auth";
import { Nav } from "../../components/nav";
import { PageHeader } from "../../components/page-header";

const TERMINAL_URL = process.env.NEXT_PUBLIC_TERMINAL_URL ?? "https://pos.zarodashop.com";

type Status = "PENDING" | "DONE" | "CANCELLED";

interface Line {
  quantity: string;
  unitPrice: string;
  taxAmount: string;
  isService: boolean;
  fitLater: boolean;
  variant: { name: string | null; product: { name: string } };
}

interface Installation {
  id: string;
  status: Status;
  note: string | null;
  doneAt: string | null;
  createdAt: string;
  branch: { name: string };
  sale: { id: string; total: string; createdAt: string; customer: { name: string; phone: string | null } | null; lineItems: Line[] };
}

const TABS: [Status, string][] = [
  ["PENDING", "To do"],
  ["DONE", "Done"],
  ["CANCELLED", "Cancelled"],
];

const kes = (n: number) => `KES ${n.toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const lineName = (l: Line) => (l.variant.name?.trim() ? `${l.variant.product.name} - ${l.variant.name.trim()}` : l.variant.product.name);
const lineTotal = (l: Line) => Number(l.quantity) * Number(l.unitPrice) + Number(l.taxAmount);

/**
 * Work sold at the till to be done later (curtains to hang, sockets to fit). Its fee waits in the books as "Installations paid, not
 * yet done" until it is marked done here. Calling one off moves the fee to income too: pay the customer back with a refund on the sale.
 */
export default function InstallationsPage() {
  const router = useRouter();
  const [session, setSessionState] = useState<Session | null>(null);
  const [tab, setTab] = useState<Status>("PENDING");
  const [rows, setRows] = useState<Installation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, tab]);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      setRows(await apiGet<Installation[]>(`/installations?status=${tab}`));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load installations.");
    } finally {
      setLoading(false);
    }
  }

  async function close(i: Installation, action: "done" | "cancel") {
    const note =
      action === "cancel"
        ? window.prompt("Why is this installation cancelled? If you pay the customer back, do it with a refund on the sale.")
        : window.prompt("Anything to note (who fitted it, when)? Optional.", "");
    if (note === null) return;
    setBusyId(i.id);
    setError(null);
    try {
      await apiPost(`/installations/${i.id}/${action}`, { note: note.trim() || undefined });
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save that.");
    } finally {
      setBusyId(null);
    }
  }

  if (!session) return null;
  const canCancel = ["OWNER", "MANAGER", "SUPERVISOR"].includes(session.role);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Nav session={session} />
      <PageHeader />
      <main className="mx-auto max-w-3xl p-4 sm:p-6">
        <h1 className="mb-1 text-xl font-bold">Installations</h1>
        <p className="mb-4 text-sm text-secondary-500">
          Fitting and other services paid for at the till and done later. The fee counts as income on the day you mark the work done.
        </p>

        <details className="mb-4 rounded-lg border border-border bg-surface p-4 text-sm" open={!loading && tab === "PENDING" && rows.length === 0}>
          <summary className="cursor-pointer font-semibold">How to start an installation job</summary>
          <ol className="mt-3 list-decimal space-y-2 pl-5 text-secondary-600">
            <li>
              Add the work as a product once, ticked <strong>This is a service</strong>, for example &ldquo;Curtain fitting&rdquo; at your fitting fee, on{" "}
              <Link href="/products" className="font-medium text-primary-600 underline">Products</Link>. An existing product can be ticked there too.
            </li>
            <li>
              At the till, sell the goods and the fitting service together. On the service line in the cart, tick <strong>Fit later</strong>, add the customer, and take the payment.{" "}
              <a href={TERMINAL_URL} className="font-medium text-primary-600 underline">Open the till</a>
            </li>
            <li>The job appears here under <strong>To do</strong>, with the customer, the items and what they paid.</li>
            <li>When the work is finished, tap <strong>Mark done</strong>. The fitting fee counts as income that day.</li>
          </ol>
        </details>

        <div className="mb-4 flex gap-2">
          {TABS.map(([key, label]) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`rounded-md px-3 py-1.5 text-sm font-medium ${tab === key ? "bg-primary-600 text-white" : "border border-border hover:bg-surface"}`}
            >
              {label}
            </button>
          ))}
        </div>

        {error && <p className="mb-4 rounded-md bg-red-950 p-3 text-sm text-red-300">{error}</p>}

        {loading ? (
          <p className="text-sm text-secondary-500">Loading...</p>
        ) : rows.length === 0 ? (
          <p className="rounded-lg border border-border p-4 text-sm text-secondary-500">
            {tab === "PENDING" ? 'Nothing waiting. A job appears here when a service is sold at the till with "Fit later" ticked (see How to start an installation job above).' : "Nothing here yet."}
          </p>
        ) : (
          <div className="space-y-3">
            {rows.map((i) => {
              const work = i.sale.lineItems.filter((l) => l.fitLater);
              const goods = i.sale.lineItems.filter((l) => !l.isService);
              return (
                <div key={i.id} className="rounded-lg border border-border bg-surface p-4 text-sm">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold">{work.map((l) => `${Number(l.quantity)} x ${lineName(l)}`).join(", ")}</p>
                      <p className="text-xs text-secondary-500">
                        Sold {new Date(i.sale.createdAt).toLocaleDateString()} · {i.branch.name}
                        {i.sale.customer ? ` · ${i.sale.customer.name}${i.sale.customer.phone ? ` (${i.sale.customer.phone})` : ""}` : ""}
                      </p>
                      {goods.length > 0 && <p className="mt-1 text-xs text-secondary-500">With: {goods.map((l) => `${Number(l.quantity)} x ${lineName(l)}`).join(", ")}</p>}
                    </div>
                    <p className="font-mono">{kes(work.reduce((t, l) => t + lineTotal(l), 0))}</p>
                  </div>
                  {i.status !== "PENDING" && (
                    <p className="mt-2 text-xs text-secondary-500">
                      {i.status === "DONE" ? "Done" : "Cancelled"} {i.doneAt ? new Date(i.doneAt).toLocaleDateString() : ""}
                      {i.note ? ` · ${i.note}` : ""}
                    </p>
                  )}
                  <div className="mt-3 flex flex-wrap gap-2">
                    {i.status === "PENDING" && (
                      <button onClick={() => void close(i, "done")} disabled={busyId === i.id} className="rounded-md bg-primary-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-primary-500 disabled:opacity-40">
                        Mark done
                      </button>
                    )}
                    {i.status === "PENDING" && canCancel && (
                      <button onClick={() => void close(i, "cancel")} disabled={busyId === i.id} className="rounded-md border border-border px-3 py-1.5 text-xs hover:bg-background disabled:opacity-40">
                        Cancel installation
                      </button>
                    )}
                    <Link href={`/sales/${i.sale.id}`} className="rounded-md border border-border px-3 py-1.5 text-xs hover:bg-background">
                      View sale
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
