"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { apiDelete, apiGet, apiPost, apiPut, ApiError } from "../../../lib/api";
import { getSession, clearSession, isBackofficeRole, type Session } from "../../../lib/auth";
import { Nav } from "../../../components/nav";
import { PageHeader } from "../../../components/page-header";

interface QboAccount { id: string; name: string; type: string }
interface ZarodaAccount { id: string; code: string; name: string; type: string; systemKey: string | null }
interface Day { day: string; status: string; total: string | null; message: string | null; sentAt: string | null }
interface Status {
  available: boolean;
  connected: boolean;
  companyName: string | null;
  homeCurrency: string | null;
  sandbox?: boolean;
  startDate: string | null;
  enabled: boolean;
  accountMap: Record<string, QboAccount>;
  lastRunAt: string | null;
  lastError: string | null;
  reconnectBy: string | null;
  accounts: ZarodaAccount[];
  days: Day[];
}
interface SyncResult { sent: number; updated: number; removed: number; empty: number; blocked: number; failed: number; more: boolean }

const button = "rounded-md bg-primary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-700 disabled:opacity-50";
const ghost = "rounded-md border border-border px-3 py-2 text-sm hover:bg-secondary-500/10 disabled:opacity-50";
const card = "space-y-3 rounded-lg border border-border bg-surface p-4";
const FAMILY: Record<string, RegExp> = { ASSET: /asset|bank|receivable/i, LIABILITY: /liabilit|payable|credit card/i, EQUITY: /equity/i, INCOME: /income/i, EXPENSE: /expense|cost of goods/i };
const TYPE_NAMES: Record<string, string> = { ASSET: "What the business owns", LIABILITY: "What the business owes", EQUITY: "Owner's money", INCOME: "Income", EXPENSE: "Costs and expenses" };
const STATUS: Record<string, { label: string; tone: string }> = {
  SENT: { label: "Sent", tone: "bg-green-950 text-green-300" },
  EMPTY: { label: "Nothing to send", tone: "bg-secondary-500/10 text-secondary-500" },
  BLOCKED: { label: "Waiting for accounts", tone: "bg-amber-950 text-amber-300" },
  FAILED: { label: "Not sent", tone: "bg-red-950 text-red-300" },
};
const ksh = (v: string | null) => (v === null ? "" : `KES ${Number(v).toLocaleString("en-KE", { minimumFractionDigits: 2 })}`);
const when = (v: string | null) => (v ? new Date(v).toLocaleString("en-KE", { dateStyle: "medium", timeStyle: "short" }) : "never");

/** Sending each day's books to the business's QuickBooks Online company, so its accountant can keep working in QuickBooks. */
export default function QuickBooksPage() {
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);
  const [status, setStatus] = useState<Status | null>(null);
  const [qbo, setQbo] = useState<QboAccount[] | null>(null);
  const [map, setMap] = useState<Record<string, string>>({});
  const [startDate, setStartDate] = useState("");
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const canEdit = session?.role === "OWNER" || session?.role === "MANAGER";

  useEffect(() => {
    const s = getSession();
    if (!s || !isBackofficeRole(s.role)) {
      clearSession();
      router.replace("/login");
      return;
    }
    setSession(s);
    const q = new URLSearchParams(window.location.search);
    if (q.get("code") && q.get("state") && q.get("realmId")) void finishConnect(q.get("code")!, q.get("state")!, q.get("realmId")!);
    else {
      if (q.get("error")) setError("QuickBooks was not connected (the sign-in was cancelled).");
      void load();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router]);

  async function load() {
    try {
      const s = await apiGet<Status>("/quickbooks");
      setStatus(s);
      setStartDate(s.startDate ?? "");
      setEnabled(s.enabled);
      setMap(Object.fromEntries(Object.entries(s.accountMap).map(([k, v]) => [k, v.id])));
      if (s.connected && (getSession()?.role === "OWNER" || getSession()?.role === "MANAGER")) void loadQbo();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not load the QuickBooks settings.");
    }
  }

  async function loadQbo() {
    try {
      const r = await apiGet<{ accounts: QboAccount[]; suggested: Record<string, QboAccount> }>("/quickbooks/accounts");
      setQbo(r.accounts);
      setMap((m) => ({ ...Object.fromEntries(Object.entries(r.suggested).map(([k, v]) => [k, v.id])), ...m }));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not read the accounts from QuickBooks.");
    }
  }

  async function act(name: string, fn: () => Promise<string | void>) {
    setBusy(name);
    setError(null);
    setNotice(null);
    try {
      const message = await fn();
      if (message) setNotice(message);
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not do that.");
    } finally {
      setBusy(null);
    }
  }

  async function finishConnect(code: string, state: string, realmId: string) {
    window.history.replaceState(null, "", "/settings/quickbooks");
    await act("connect", async () => {
      const r = await apiPost<{ companyName: string | null }>("/quickbooks/connect", { code, state, realmId });
      return `Connected to ${r.companyName ?? "QuickBooks"}. Now match your accounts below.`;
    });
  }

  const connect = () => act("connect", async () => {
    const { url } = await apiPost<{ url: string }>("/quickbooks/connect/start", {});
    window.location.href = url;
  });

  const save = () => act("save", async () => {
    await apiPut("/quickbooks/settings", { startDate: startDate || undefined, enabled, accountMap: map });
    return enabled ? "Saved. Zaroda sends each closed day to QuickBooks within the hour, or press Send now." : "Saved. Sending is switched off.";
  });

  const sendNow = () => act("sync", async () => {
    const r = await apiPost<SyncResult>("/quickbooks/sync", {});
    const parts = [r.sent && `${r.sent} days sent`, r.updated && `${r.updated} updated`, r.removed && `${r.removed} removed`, r.blocked && `${r.blocked} waiting for accounts`, r.failed && `${r.failed} not sent`].filter(Boolean);
    return `${parts.length ? parts.join(", ") : "Nothing new to send"}.${r.more ? " More days are waiting: press Send now again." : ""}`;
  });

  const disconnect = () => {
    if (!window.confirm("Stop sending to QuickBooks and disconnect? What was already sent stays in QuickBooks.")) return;
    void act("disconnect", async () => {
      await apiDelete("/quickbooks/connect");
      return "Disconnected from QuickBooks.";
    });
  };

  const groups = useMemo(() => {
    const out: Record<string, ZarodaAccount[]> = {};
    for (const a of status?.accounts ?? []) (out[a.type] ??= []).push(a);
    return out;
  }, [status]);
  const unmatched = (status?.accounts ?? []).filter((a) => !map[a.id]).length;

  if (!session) return null;
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Nav session={session} />
      <PageHeader />
      <main className="mx-auto max-w-4xl space-y-4 p-4 sm:p-6">
        <h1 className="text-xl font-bold">QuickBooks Online</h1>
        <p className="text-sm text-secondary-500">
          Your accountant can keep working in QuickBooks Online. Every day, once it is over, Zaroda sends that day&apos;s books there as one journal entry: sales, VAT, payments received, cost of goods sold, expenses, purchases and payroll, each on the QuickBooks account you choose. If a day changes later in Zaroda (a void, a late sale), its entry in QuickBooks is updated.
        </p>
        {error && <p className="rounded-md bg-red-950 p-3 text-sm text-red-300">{error}</p>}
        {notice && <p className="rounded-md bg-green-950 p-3 text-sm text-green-300">{notice}</p>}
        {!status && !error && <p className="text-sm text-secondary-500">Loading...</p>}

        {status && !status.available && (
          <section className={card}><p className="text-sm">The QuickBooks link is not switched on for Zaroda yet. Ask Zaroda support.</p></section>
        )}

        {status?.available && !status.connected && (
          <section className={card}>
            <h2 className="font-semibold">Connect your QuickBooks company</h2>
            <p className="text-sm text-secondary-500">You sign in to QuickBooks (Intuit) and choose the company. Zaroda never sees your QuickBooks password, and you can disconnect at any time.</p>
            {status.lastError && <p className="text-sm text-red-300">{status.lastError}</p>}
            {canEdit && <button className={button} disabled={busy !== null} onClick={() => void connect()}>{busy === "connect" ? "Opening QuickBooks..." : "Connect to QuickBooks"}</button>}
          </section>
        )}

        {status?.connected && (
          <>
            <section className={card}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-semibold">Connected to {status.companyName ?? "QuickBooks"}</h2>
                  <p className="text-sm text-secondary-500">Last sent: {when(status.lastRunAt)}{status.reconnectBy ? `. Connect again before ${new Date(status.reconnectBy).toLocaleDateString("en-KE", { dateStyle: "medium" })} if Zaroda has not sent anything for a long time.` : ""}</p>
                </div>
                {canEdit && <button className={ghost} disabled={busy !== null} onClick={disconnect}>Disconnect</button>}
              </div>
              {status.homeCurrency && status.homeCurrency !== "KES" && (status.sandbox ? (
                <p className="rounded-md bg-amber-950 p-3 text-sm text-amber-300">Test mode: this Intuit test company keeps its books in {status.homeCurrency}. Zaroda sends the Kenya shilling amounts as they are, only to check the link works. A real company must use KES.</p>
              ) : (
                <p className="rounded-md bg-red-950 p-3 text-sm text-red-300">This QuickBooks company keeps its books in {status.homeCurrency}. Zaroda can only send to a company that uses Kenya shillings (KES).</p>
              ))}
              {status.lastError && <p className="text-sm text-red-300">{status.lastError}</p>}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="text-sm">
                  First day to send
                  <input type="date" value={startDate} disabled={!canEdit} onChange={(e) => setStartDate(e.target.value)} className="mt-1 block w-full rounded-md border border-border bg-background p-2 text-sm" />
                  <span className="mt-1 block text-xs text-secondary-500">Days before this are not sent. Choose the day after the last day your accountant already has in QuickBooks.</span>
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={enabled} disabled={!canEdit} onChange={(e) => setEnabled(e.target.checked)} className="h-4 w-4" />
                  Send each day&apos;s books to QuickBooks
                </label>
              </div>
            </section>

            <section className={card}>
              <h2 className="font-semibold">Match your accounts</h2>
              <p className="text-sm text-secondary-500">
                For each Zaroda account, choose the QuickBooks account it goes to. Zaroda has filled in what it could guess: check every line with your accountant. Only accounts of the same kind are offered. A day that uses an account with no match waits until you choose one.
              </p>
              {canEdit && !qbo && <button className={ghost} onClick={() => void loadQbo()}>Load the QuickBooks accounts</button>}
              {Object.entries(groups).map(([type, list]) => (
                <div key={type}>
                  <h3 className="mt-2 text-sm font-semibold">{TYPE_NAMES[type] ?? type}</h3>
                  <div className="mt-1 divide-y divide-border rounded-md border border-border">
                    {list.map((a) => {
                      const options = (qbo ?? []).filter((q) => FAMILY[a.type]?.test(q.type));
                      const current = status.accountMap[a.id];
                      return (
                        <div key={a.id} className="grid grid-cols-1 items-center gap-2 p-2 text-sm sm:grid-cols-2">
                          <span><span className="font-mono text-secondary-500">{a.code}</span> {a.name}</span>
                          {qbo ? (
                            <select value={map[a.id] ?? ""} disabled={!canEdit} onChange={(e) => setMap({ ...map, [a.id]: e.target.value })} className={`rounded-md border bg-background p-2 text-sm ${map[a.id] ? "border-border" : "border-amber-500"}`}>
                              <option value="">(not matched)</option>
                              {options.map((q) => <option key={q.id} value={q.id}>{q.name} ({q.type})</option>)}
                            </select>
                          ) : (
                            <span className="text-secondary-500">{current ? `${current.name} (${current.type})` : "not matched"}</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
              {canEdit && (
                <div className="flex flex-wrap items-center gap-3">
                  <button className={button} disabled={busy !== null || !qbo} onClick={() => void save()}>{busy === "save" ? "Saving..." : "Save"}</button>
                  {qbo && unmatched > 0 && <span className="text-sm text-amber-300">{unmatched} accounts not matched yet. That is fine if the business never uses them.</span>}
                </div>
              )}
            </section>

            <section className={card}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-semibold">What was sent</h2>
                {canEdit && status.enabled && <button className={ghost} disabled={busy !== null} onClick={() => void sendNow()}>{busy === "sync" ? "Sending..." : "Send now"}</button>}
              </div>
              <p className="text-sm text-secondary-500">A day is sent once it is over. Each one is a journal entry in QuickBooks numbered ZR-YYYYMMDD.</p>
              {status.days.length === 0 ? (
                <p className="text-sm text-secondary-500">Nothing sent yet.</p>
              ) : (
                <div className="overflow-x-auto rounded-md border border-border">
                  <table className="w-full text-sm">
                    <thead className="bg-surface text-left text-xs uppercase text-secondary-500">
                      <tr><th className="p-2">Day</th><th className="p-2">Status</th><th className="p-2 text-right">Total</th><th className="p-2">Note</th><th className="p-2" /></tr>
                    </thead>
                    <tbody>
                      {status.days.map((d) => (
                        <tr key={d.day} className="border-t border-border">
                          <td className="whitespace-nowrap p-2 font-mono">{d.day}</td>
                          <td className="p-2"><span className={`rounded px-2 py-0.5 text-xs ${STATUS[d.status]?.tone ?? ""}`}>{STATUS[d.status]?.label ?? d.status}</span></td>
                          <td className="whitespace-nowrap p-2 text-right">{d.status === "EMPTY" ? "" : ksh(d.total)}</td>
                          <td className="p-2 text-secondary-500">{d.message}</td>
                          <td className="p-2 text-right">
                            {canEdit && d.status === "SENT" && (
                              <button className="text-xs underline" disabled={busy !== null} onClick={() => void act("resend", async () => {
                                await apiPost(`/quickbooks/days/${d.day}/resend`, {});
                                return `${d.day} will be sent again. Press Send now, or wait for the next hourly send.`;
                              })}>Send again</button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
