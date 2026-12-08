"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { apiGet, apiPatch, apiPost, apiPut, ApiError } from "../../lib/api";
import { getSession, clearSession, isBackofficeRole, type Session } from "../../lib/auth";
import { Nav } from "../../components/nav";
import { PageHeader } from "../../components/page-header";

interface SchoolLite {
  id: string;
  name: string;
  owed: number;
  credit: number;
  bouncedCheques?: number;
}
interface Invoice {
  id: string;
  invoiceNumber: string;
  isOpening?: boolean;
  bounceFee?: boolean;
  status: "ISSUED" | "PARTIALLY_PAID" | "PAID" | "VOID" | "WRITTEN_OFF";
  issueDate: string;
  dueDate: string;
  school: { id: string; name: string };
  total: number;
  amountPaid: number;
  creditAmount: number;
  creditNotes: { id: string; creditNumber: string; total: number }[];
  balance: number;
}
interface CreditLine {
  invoiceLineId: string;
  description: string;
  unitPrice: number;
  taxRate: number;
  invoiced: number;
  credited: number;
  available: number;
  canRestock: boolean;
}
interface CreditNote {
  id: string;
  creditNumber: string;
  issueDate: string;
  reasonText: string;
  school: { id: string; name: string };
  invoice: { id: string; invoiceNumber: string };
  total: number;
  restocked: boolean;
}
interface Branch {
  id: string;
  name: string;
}
const REASONS: [string, string][] = [
  ["RETURNED", "Goods returned"],
  ["DAMAGED", "Goods damaged"],
  ["SHORT_DELIVERY", "Short delivery"],
  ["PRICE_ERROR", "Price correction"],
  ["OTHER", "Other"],
];
interface Payment {
  id: string;
  receiptNumber: string;
  status: "RECEIVED" | "BOUNCED";
  school: { id: string; name: string };
  amount: number;
  method: string;
  reference: string | null;
  receivedOn: string;
  onAccount: number;
  bounceReason: string | null;
}
interface Receivables {
  rows: { schoolId: string; name: string; phone: string; owed: number; overdue: number; credit: number; openInvoices: number; ageing: { CURRENT: number; DAYS_1_30: number; DAYS_31_60: number; DAYS_61_90: number; OVER_90: number } | null }[];
  totals: { owed: number; overdue: number; credit: number };
}

const kes = (n: number) => `KES ${n.toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const today = () => new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10);
const field = "mt-1 w-full rounded-md border border-border bg-surface p-2 text-sm";
const METHODS: [string, string][] = [
  ["CHEQUE", "Cheque"],
  ["BANK_TRANSFER", "Bank transfer"],
  ["MPESA", "M-Pesa"],
  ["CASH", "Cash"],
  ["WITHHOLDING_TAX", "Tax withheld by the school (no money)"],
];
const INVOICE_LABEL: Record<Invoice["status"], string> = { ISSUED: "Unpaid", PARTIALLY_PAID: "Part paid", PAID: "Paid", VOID: "Cancelled", WRITTEN_OFF: "Written off" };
const INVOICE_TONE: Record<Invoice["status"], string> = { ISSUED: "bg-amber-900 text-amber-200", PARTIALLY_PAID: "bg-blue-900 text-blue-200", PAID: "bg-green-900 text-green-200", VOID: "bg-secondary-500/20 text-secondary-500", WRITTEN_OFF: "bg-red-950 text-red-300" };

interface OpenInvoice {
  id: string;
  invoiceNumber: string;
  issueDate: string;
  dueDate: string;
  total: number;
  balance: number;
}
interface Overdue {
  id: string;
  invoiceNumber: string;
  school: { id: string; name: string; contactName: string | null; phone: string };
  dueDate: string;
  daysLate: number;
  balance: number;
  expectedPaymentDate: string | null;
  promiseBroken: boolean;
  disputed: boolean;
  disputeNote: string | null;
  note: string | null;
  responsibleId: string | null;
}
interface Staff {
  id: string;
  role: string;
  user: { fullName: string };
}

interface Withholding {
  totals: { withheld: number; withCertificate: number; withoutCertificate: number; bySchool: { schoolId: string; schoolName: string; withheld: number; withoutCertificate: number }[] };
  rows: { id: string; receiptNumber: string; school: { id: string; name: string }; receivedOn: string; amount: number; certificateNumber: string | null; certificateReceivedOn: string | null; daysWaiting: number; certificate: "RECEIVED" | "WAITING" | "MISSING" }[];
}

interface RetentionRow {
  invoiceId: string;
  invoiceNumber: string;
  school: { id: string; name: string };
  contract: { contractNumber: string; title: string } | null;
  retained: number;
  held: number;
  released: number;
  expectedReleaseDate: string | null;
  requestedAt: string | null;
  disputed: boolean;
  disputeNote: string | null;
  note: string | null;
  state: "HELD" | "DUE_FOR_RELEASE" | "DISPUTED" | "RELEASED";
  daysLate: number;
}
interface Retention {
  totals: { held: number; dueForRelease: number; disputed: number; released: number };
  bySchool: { schoolId: string; schoolName: string; held: number }[];
  rows: RetentionRow[];
}

interface BadDebts {
  settings: { rates: { D1_30: number; D31_60: number; D61_90: number; D91_180: number; D181_PLUS: number }; approvalThreshold: number };
  provision: { total: number; overdue: number; byBand: { band: string; label: string; rate: number; amount: number; provision: number }[]; bySchool: { schoolId: string; schoolName: string; overdue: number; provision: number }[] };
  pendingWriteOffs: number;
  writtenOffToDate: number;
  history: { id: string; asOf: string; amount: number; previous: number; overdue: number; note: string | null; byName: string | null }[];
}
interface WriteOff {
  id: string;
  status: "PENDING" | "APPROVED" | "REJECTED" | "REVERSED";
  amount: number;
  reason: string;
  invoice: { id: string; invoiceNumber: string; total: number };
  school: { id: string; name: string };
  requestedByName: string | null;
  decidedByName: string | null;
  overrideReason: string | null;
  reversalReason: string | null;
}

type Tab = "owing" | "chasing" | "invoices" | "payments" | "credits" | "tax" | "retention" | "baddebts";

/** What schools owe, the invoices, and the money received (cheques, transfers) with its receipts. */
export default function SchoolMoneyPage() {
  const router = useRouter();
  const [session, setSessionState] = useState<Session | null>(null);
  const [tab, setTab] = useState<Tab>("owing");
  const [schoolFilter, setSchoolFilter] = useState("");
  const [schools, setSchools] = useState<SchoolLite[]>([]);
  const [receivables, setReceivables] = useState<Receivables | null>(null);
  const [invoices, setInvoices] = useState<Invoice[] | null>(null);
  const [payments, setPayments] = useState<Payment[] | null>(null);
  const [creditNotes, setCreditNotes] = useState<CreditNote[] | null>(null);
  const [overdue, setOverdue] = useState<{ rows: Overdue[]; totals: { count: number; owed: number; disputed: number; brokenPromises: number } } | null>(null);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [wht, setWht] = useState<Withholding | null>(null);
  const [ret, setRet] = useState<Retention | null>(null);
  const [retShowAll, setRetShowAll] = useState(false);
  const [bd, setBd] = useState<BadDebts | null>(null);
  const [writeOffs, setWriteOffs] = useState<WriteOff[]>([]);
  const [bdRules, setBdRules] = useState<{ rate1To30: string; rate31To60: string; rate61To90: string; rate91To180: string; rateOver180: string; approvalThreshold: string } | null>(null);
  const [woForm, setWoForm] = useState<{ invoiceId: string; amount: string; reason: string } | null>(null);
  // the school also withheld tax on this payment
  const [withhold, setWithhold] = useState(false);
  const [whtAmount, setWhtAmount] = useState("");
  const [whtCert, setWhtCert] = useState("");
  const [chaseId, setChaseId] = useState<string | null>(null);
  const [chase, setChase] = useState({ expected: "", disputed: false, disputeNote: "", note: "", responsibleId: "" });
  // Choosing which invoices a payment pays
  const [openInv, setOpenInv] = useState<OpenInvoice[]>([]);
  const [choose, setChoose] = useState(false);
  const [alloc, setAlloc] = useState<Record<string, string>>({});
  const [branches, setBranches] = useState<Branch[]>([]);

  // Make a credit note
  const [creditFor, setCreditFor] = useState<{ invoice: Invoice; lines: CreditLine[]; remaining: number } | null>(null);
  const [creditQty, setCreditQty] = useState<Record<string, string>>({});
  const [creditReason, setCreditReason] = useState("RETURNED");
  const [creditNoteText, setCreditNoteText] = useState("");
  const [cameBack, setCameBack] = useState(true);
  const [creditBranch, setCreditBranch] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [bounceFor, setBounceFor] = useState<{ id: string; reason: string; bankCharge: string; fee: string } | null>(null);

  // Receive a payment
  const [showForm, setShowForm] = useState(false);
  const [schoolId, setSchoolId] = useState("");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("CHEQUE");
  const [reference, setReference] = useState("");
  const [bankName, setBankName] = useState("");
  const [chequeDate, setChequeDate] = useState("");
  const [receivedOn, setReceivedOn] = useState(today());

  const canEdit = session?.role === "OWNER" || session?.role === "MANAGER";

  const load = useCallback(async () => {
    try {
      const q = schoolFilter ? `?schoolId=${schoolFilter}` : "";
      const [list, rec, inv, pay, cns, od, tax, rt, bad, wos] = await Promise.all([
        apiGet<SchoolLite[]>("/school-supplier/schools"),
        apiGet<Receivables>("/school-supplier/receivables"),
        apiGet<Invoice[]>(`/school-supplier/invoices${q}`),
        apiGet<Payment[]>(`/school-supplier/payments${q}`),
        apiGet<CreditNote[]>(`/school-supplier/credit-notes${q}`),
        apiGet<NonNullable<typeof overdue>>("/school-supplier/overdue"),
        apiGet<Withholding>("/school-supplier/withholding"),
        apiGet<Retention>("/school-supplier/retention"),
        apiGet<BadDebts>("/school-supplier/bad-debts"),
        apiGet<WriteOff[]>("/school-supplier/write-offs"),
      ]);
      setRet(rt);
      setBd(bad);
      setWriteOffs(wos);
      setCreditNotes(cns);
      setOverdue(od);
      setWht(tax);
      setSchools(list);
      setReceivables(rec);
      setInvoices(inv);
      setPayments(pay);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load this.");
    }
  }, [schoolFilter]);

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
    void apiGet<Staff[]>("/org-users").then(setStaff).catch(() => undefined);
    void apiGet<Branch[]>("/branches")
      .then((b) => {
        setBranches(b);
        setCreditBranch((cur) => cur || b[0]?.id || "");
      })
      .catch(() => undefined);
    const wanted = new URLSearchParams(window.location.search).get("school");
    if (wanted) {
      setSchoolFilter(wanted);
      setSchoolId(wanted);
      setTab("invoices");
    }
  }, [router]);

  useEffect(() => {
    if (session) void load();
  }, [session, load]);

  useEffect(() => {
    setChoose(false);
    setAlloc({});
    if (!showForm || !schoolId) {
      setOpenInv([]);
      return;
    }
    let live = true;
    apiGet<OpenInvoice[]>(`/school-supplier/schools/${schoolId}/open-invoices`)
      .then((r) => live && setOpenInv(r))
      .catch(() => live && setOpenInv([]));
    return () => {
      live = false;
    };
  }, [showForm, schoolId]);

  /** Spreads the amount over the invoices oldest first, as the system would by itself - a starting point to change. */
  function fillOldestFirst() {
    let left = Math.round(settleTotal * 100);
    const next: Record<string, string> = {};
    for (const i of openInv) {
      const take = Math.min(left, Math.round(i.balance * 100));
      if (take > 0) next[i.id] = (take / 100).toFixed(2);
      left -= take;
    }
    setAlloc(next);
  }
  // what the payment settles in all: the money, plus any tax the school kept back
  const taxOnly = method === "WITHHOLDING_TAX";
  const settleTotal = Number(amount || 0) + (withhold && !taxOnly ? Number(whtAmount || 0) : 0);
  const allocTotal = openInv.reduce((sum, i) => sum + Math.round(Number(alloc[i.id] || 0) * 100), 0) / 100;

  async function receive(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const chosen = choose ? openInv.filter((i) => Number(alloc[i.id] || 0) > 0).map((i) => ({ invoiceId: i.id, amount: Number(alloc[i.id]) })) : undefined;
      // when the school withheld tax as well, the chosen invoices are paid first with the money and then with the tax
      let cashAllocs = chosen;
      let taxAllocs: { invoiceId: string; amount: number }[] | undefined;
      if (chosen && withhold && !taxOnly) {
        let left = Math.round(Number(amount) * 100);
        cashAllocs = [];
        taxAllocs = [];
        for (const a of chosen) {
          const cents = Math.round(a.amount * 100);
          const take = Math.min(left, cents);
          if (take > 0) cashAllocs.push({ invoiceId: a.invoiceId, amount: take / 100 });
          if (cents - take > 0) taxAllocs.push({ invoiceId: a.invoiceId, amount: (cents - take) / 100 });
          left -= take;
        }
      }
      const paid = await apiPost<{ id: string; receiptNumber: string; onAccount: number }>("/school-supplier/payments", {
        schoolId,
        amount: Number(amount),
        method,
        reference: taxOnly ? undefined : reference.trim() || undefined,
        certificateNumber: taxOnly ? reference.trim() || undefined : undefined,
        bankName: bankName.trim() || undefined,
        chequeDate: chequeDate || undefined,
        receivedOn,
        allocations: cashAllocs,
      });
      if (withhold && !taxOnly && Number(whtAmount) > 0)
        await apiPost("/school-supplier/payments", {
          schoolId,
          amount: Number(whtAmount),
          method: "WITHHOLDING_TAX",
          certificateNumber: whtCert.trim() || undefined,
          receivedOn,
          allocations: taxAllocs,
        });
      setNotice(`Receipt ${paid.receiptNumber} made.${paid.onAccount > 0 ? ` ${kes(paid.onAccount)} is more than they owed and is kept as credit.` : ""}`);
      setAmount("");
      setWithhold(false);
      setWhtAmount("");
      setWhtCert("");
      setReference("");
      setBankName("");
      setChequeDate("");
      setShowForm(false);
      window.open(`/school-print/receipt/${paid.id}`, "_blank");
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not record that payment.");
    } finally {
      setBusy(false);
    }
  }

  async function bounce(p: Payment) {
    if (!bounceFor || bounceFor.reason.trim().length < 3) return;
    setBusy(true);
    setError(null);
    try {
      const r = await apiPost<{ bouncedCheques: number; feeInvoiceNumber: string | null }>(`/school-supplier/payments/${p.id}/bounce`, {
        reason: bounceFor.reason.trim(),
        bankCharge: bounceFor.bankCharge ? Number(bounceFor.bankCharge) : undefined,
        fee: bounceFor.fee ? Number(bounceFor.fee) : undefined,
      });
      setNotice(
        [
          `${p.receiptNumber} marked as not cleared. The invoices it paid are owing again.`,
          bounceFor.bankCharge ? `The bank's charge of ${kes(Number(bounceFor.bankCharge))} is recorded under Expenses (bank charges).` : null,
          r.feeInvoiceNumber ? `A fee of ${kes(Number(bounceFor.fee))} was added to ${p.school.name}'s account (invoice ${r.feeInvoiceNumber}).` : null,
          `${p.school.name} has been sent a message saying so.`,
          r.bouncedCheques > 1 ? `${p.school.name} has now had ${r.bouncedCheques} cheques bounce - consider asking for bank transfer or M-Pesa only.` : null,
        ]
          .filter(Boolean)
          .join(" "),
      );
      setBounceFor(null);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not do that.");
    } finally {
      setBusy(false);
    }
  }

  async function voidInvoice(i: Invoice) {
    const why = window.prompt(`Cancel invoice ${i.invoiceNumber}? Stock is not put back. Why?`);
    if (!why || why.trim().length < 3) return;
    try {
      await apiPost(`/school-supplier/invoices/${i.id}/void`, { reason: why.trim() });
      setNotice(`${i.invoiceNumber} cancelled.`);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not cancel it.");
    }
  }

  async function openCredit(i: Invoice) {
    try {
      const r = await apiGet<{ lines: CreditLine[]; remaining: number }>(`/school-supplier/invoices/${i.id}/creditable`);
      setCreditFor({ invoice: i, lines: r.lines, remaining: r.remaining });
      setCreditQty({});
      setCreditReason("RETURNED");
      setCreditNoteText("");
      setCameBack(true);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not open that invoice.");
    }
  }

  async function makeCredit() {
    if (!creditFor) return;
    const chosen = creditFor.lines.filter((l) => Number(creditQty[l.invoiceLineId] ?? 0) > 0);
    if (chosen.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      const made = await apiPost<{ id: string; creditNumber: string; total: number }>("/school-supplier/credit-notes", {
        invoiceId: creditFor.invoice.id,
        reason: creditReason,
        note: creditNoteText.trim() || undefined,
        branchId: cameBack ? creditBranch || undefined : undefined,
        lines: chosen.map((l) => ({
          invoiceLineId: l.invoiceLineId,
          quantity: Number(creditQty[l.invoiceLineId]),
          restock: cameBack && l.canRestock ? Number(creditQty[l.invoiceLineId]) : 0,
        })),
      });
      setNotice(`Credit note ${made.creditNumber} for ${kes(made.total)} made. The school has been told.`);
      setCreditFor(null);
      window.open(`/school-print/credit-note/${made.id}`, "_blank");
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not make the credit note.");
    } finally {
      setBusy(false);
    }
  }

  if (!session) return null;
  const todayKey = today();

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Nav session={session} />
      <PageHeader />
      <main className="mx-auto max-w-4xl space-y-4 p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-xl font-bold">School invoices &amp; payments</h1>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
            <Link href="/schools" className="text-primary-600 hover:underline">Schools</Link>
            <Link href="/school-orders" className="text-primary-600 hover:underline">School orders</Link>
          </div>
        </div>

        {receivables && (
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="rounded-lg border border-border bg-surface p-3">
              <p className="text-xs text-secondary-500">Schools owe you</p>
              <p className="font-mono text-base font-bold sm:text-lg">{kes(receivables.totals.owed)}</p>
            </div>
            <div className="rounded-lg border border-border bg-surface p-3">
              <p className="text-xs text-secondary-500">Of that, late</p>
              <p className="font-mono text-base font-bold sm:text-lg text-red-400">{kes(receivables.totals.overdue)}</p>
            </div>
            <div className="rounded-lg border border-border bg-surface p-3">
              <p className="text-xs text-secondary-500">Paid in advance</p>
              <p className="font-mono text-base font-bold sm:text-lg text-green-400">{kes(receivables.totals.credit)}</p>
            </div>
          </div>
        )}

        {error && <p className="rounded-md bg-red-950 p-3 text-sm text-red-300">{error}</p>}
        {notice && <p className="rounded-md bg-green-950 p-3 text-sm text-green-300">{notice}</p>}

        {canEdit && (
          <div>
            {!showForm ? (
              <button onClick={() => setShowForm(true)} className="rounded-md bg-primary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-700">
                Receive a payment
              </button>
            ) : (
              <form onSubmit={receive} className="space-y-3 rounded-lg border border-border bg-surface p-4">
                <h2 className="font-semibold">Receive a payment</h2>
                <p className="text-xs text-secondary-500">It may be part of what they owe. It pays their oldest invoice first, and anything extra is kept as credit. A receipt is made for you to print.</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="text-sm">
                    From which school?
                    <select required value={schoolId} onChange={(e) => setSchoolId(e.target.value)} className={field}>
                      <option value="">Choose...</option>
                      {schools.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} (owes {kes(s.owed)})
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-sm">
                    {taxOnly ? "Tax withheld (KES)" : "Amount received (KES)"}
                    <input required type="number" inputMode="decimal" min={1} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} className={field} />
                  </label>
                  <label className="text-sm">
                    How did they pay?
                    <select value={method} onChange={(e) => setMethod(e.target.value)} className={field}>
                      {METHODS.map(([k, l]) => (
                        <option key={k} value={k}>{l}</option>
                      ))}
                    </select>
                  </label>
                  {method === "CHEQUE" && (schools.find((s) => s.id === schoolId)?.bouncedCheques ?? 0) > 0 && (
                    <p className="rounded-md border border-warning-600/40 bg-warning-50 p-2 text-sm text-warning-700 sm:col-span-2">
                      {schools.find((s) => s.id === schoolId)!.bouncedCheques === 1 ? "A cheque" : `${schools.find((s) => s.id === schoolId)!.bouncedCheques} cheques`} from this school bounced before. You may want to wait for this one to clear, or ask for a bank transfer or M-Pesa.
                    </p>
                  )}
                  <label className="text-sm">
                    {method === "CHEQUE" ? "Cheque number" : method === "MPESA" ? "M-Pesa code" : taxOnly ? "Withholding certificate number" : "Reference"} {method !== "CHEQUE" && <span className="text-secondary-500">(optional)</span>}
                    <input required={method === "CHEQUE"} maxLength={60} value={reference} onChange={(e) => setReference(e.target.value)} className={field} />
                  </label>
                  {(method === "CHEQUE" || method === "BANK_TRANSFER") && (
                    <label className="text-sm">
                      Bank <span className="text-secondary-500">(optional)</span>
                      <input maxLength={80} value={bankName} onChange={(e) => setBankName(e.target.value)} className={field} />
                    </label>
                  )}
                  {method === "CHEQUE" && (
                    <label className="text-sm">
                      Date on the cheque <span className="text-secondary-500">(optional)</span>
                      <input type="date" value={chequeDate} onChange={(e) => setChequeDate(e.target.value)} className={field} />
                    </label>
                  )}
                  <label className="text-sm">
                    Date received
                    <input type="date" max={today()} value={receivedOn} onChange={(e) => setReceivedOn(e.target.value)} className={field} />
                  </label>
                </div>
                {!taxOnly && (
                  <div className="space-y-2 rounded-md border border-border p-3">
                    <label className="flex items-center gap-2 text-sm">
                      <input type="checkbox" checked={withhold} onChange={(e) => setWithhold(e.target.checked)} />
                      The school also kept back withholding tax
                    </label>
                    {withhold && (
                      <div className="grid gap-3 sm:grid-cols-2">
                        <label className="text-sm">
                          Tax withheld (KES)
                          <input type="number" inputMode="decimal" min={1} step="0.01" value={whtAmount} onChange={(e) => setWhtAmount(e.target.value)} className={field} />
                        </label>
                        <label className="text-sm">
                          Withholding certificate number <span className="text-secondary-500">(if it has come)</span>
                          <input maxLength={60} value={whtCert} onChange={(e) => setWhtCert(e.target.value)} className={field} />
                        </label>
                        <p className="text-xs text-secondary-500 sm:col-span-2">The money and the tax together settle the invoices. The school sends the certificate afterwards: record it in the Tax withheld tab.</p>
                      </div>
                    )}
                  </div>
                )}
                {openInv.length > 0 && (
                  <div className="space-y-2 rounded-md border border-border p-3">
                    <label className="flex items-center gap-2 text-sm">
                      <input type="checkbox" checked={choose} onChange={(e) => { setChoose(e.target.checked); if (e.target.checked) fillOldestFirst(); }} />
                      I want to choose which invoices this pays
                    </label>
                    {choose && (
                      <>
                        <table className="w-full text-sm">
                          <thead>
                            <tr className="text-left text-xs uppercase text-secondary-500">
                              <th className="py-1">Invoice</th>
                              <th className="py-1">Due</th>
                              <th className="py-1 text-right">Owes</th>
                              <th className="py-1 text-right">Pay</th>
                            </tr>
                          </thead>
                          <tbody>
                            {openInv.map((i) => (
                              <tr key={i.id} className="border-t border-border">
                                <td className="py-1 font-mono text-xs">{i.invoiceNumber}</td>
                                <td className={`py-1 text-xs ${i.dueDate < today() ? "text-red-400" : ""}`}>{i.dueDate}</td>
                                <td className="py-1 text-right">{kes(i.balance)}</td>
                                <td className="py-1 text-right">
                                  <input type="number" min={0} max={i.balance} step="0.01" value={alloc[i.id] ?? ""} onChange={(e) => setAlloc((a) => ({ ...a, [i.id]: e.target.value }))} className="w-28 rounded-md border border-border bg-surface p-1 text-right" />
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        <p className="text-xs text-secondary-500">
                          Set against invoices: {kes(allocTotal)} of {kes(settleTotal)}.
                          {allocTotal > settleTotal ? <span className="ml-1 text-red-400">That is more than the payment.</span> : settleTotal > allocTotal ? ` The other ${kes(settleTotal - allocTotal)} is kept as credit.` : ""}
                          <button type="button" onClick={fillOldestFirst} className="ml-2 text-primary-600 hover:underline">Start again, oldest first</button>
                        </p>
                      </>
                    )}
                  </div>
                )}
                <div className="flex gap-2">
                  <button type="submit" disabled={busy || !schoolId || !amount || (choose && allocTotal > settleTotal) || (withhold && !taxOnly && !(Number(whtAmount) > 0))} className="rounded-md bg-primary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-700 disabled:opacity-50">
                    {busy ? "Saving..." : "Make receipt"}
                  </button>
                  <button type="button" onClick={() => setShowForm(false)} className="rounded-md border border-border px-4 py-2 text-sm hover:bg-secondary-500/10">
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="-mx-4 flex w-[calc(100%+2rem)] gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:w-auto sm:flex-wrap sm:px-0">
            {(
              [
                ["owing", "Who owes"],
                ["chasing", `Chasing${overdue && overdue.totals.count > 0 ? ` (${overdue.totals.count})` : ""}`],
                ["invoices", "Invoices"],
                ["payments", "Payments received"],
                ["credits", "Credit notes"],
                ["tax", "Tax withheld"],
                ["retention", `Retention${ret && ret.totals.dueForRelease > 0 ? " (!)" : ""}`],
                ["baddebts", `Bad debts${bd && bd.pendingWriteOffs > 0 ? ` (${bd.pendingWriteOffs})` : ""}`],
              ] as [Tab, string][]
            ).map(([key, label]) => (
              <button key={key} onClick={() => setTab(key)} className={`shrink-0 whitespace-nowrap rounded-full border px-3 py-1 text-sm ${tab === key ? "border-primary-600 bg-primary-600 text-white" : "border-border hover:bg-secondary-500/10"}`}>
                {label}
              </button>
            ))}
          </div>
          {tab !== "owing" && tab !== "chasing" && tab !== "tax" && tab !== "retention" && tab !== "baddebts" && (
            <select value={schoolFilter} onChange={(e) => setSchoolFilter(e.target.value)} className="rounded-md border border-border bg-surface p-1.5 text-sm">
              <option value="">All schools</option>
              {schools.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          )}
        </div>

        {tab === "owing" && (
          <section>
            {receivables && receivables.rows.length === 0 && <p className="rounded-lg border border-border bg-surface p-4 text-sm text-secondary-500">No school owes you anything right now.</p>}
            <ul className="divide-y divide-border rounded-lg border border-border bg-surface">
              {receivables?.rows.map((r) => (
                <li key={r.schoolId} className="space-y-1 p-3 text-sm">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold">{r.name}</p>
                      <p className="text-xs text-secondary-500">{r.openInvoices} unpaid {r.openInvoices === 1 ? "invoice" : "invoices"}</p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="shrink-0 whitespace-nowrap font-mono text-base font-bold">{kes(r.owed)}</p>
                      {r.overdue > 0 && <p className="text-xs text-red-400">{kes(r.overdue)} late</p>}
                      {r.credit > 0 && <p className="text-xs text-green-400">{kes(r.credit)} paid in advance</p>}
                    </div>
                  </div>
                  {r.ageing && r.overdue > 0 && (
                    <p className="text-xs text-secondary-500">
                      Late by: 1-30 days {kes(r.ageing.DAYS_1_30)} · 31-60 {kes(r.ageing.DAYS_31_60)} · 61-90 {kes(r.ageing.DAYS_61_90)} · over 90 {kes(r.ageing.OVER_90)}
                    </p>
                  )}
                  <p className="flex gap-4 text-xs">
                    <Link href={`/school-print/statement/${r.schoolId}`} target="_blank" className="text-primary-600 hover:underline">Statement</Link>
                    <button onClick={() => { setSchoolFilter(r.schoolId); setSchoolId(r.schoolId); setTab("invoices"); }} className="text-primary-600 hover:underline">See invoices</button>
                  </p>
                </li>
              ))}
            </ul>
          </section>
        )}

        {tab === "chasing" && (
          <section className="space-y-3">
            {overdue && overdue.rows.length === 0 && <p className="rounded-lg border border-border bg-surface p-4 text-sm text-secondary-500">Nothing is late. Well done.</p>}
            {overdue && overdue.rows.length > 0 && (
              <p className="text-sm text-secondary-500">
                {overdue.totals.count} late {overdue.totals.count === 1 ? "invoice" : "invoices"}, {kes(overdue.totals.owed)} in all
                {overdue.totals.disputed > 0 ? ` · ${kes(overdue.totals.disputed)} disputed` : ""}
                {overdue.totals.brokenPromises > 0 ? ` · ${overdue.totals.brokenPromises} promised date${overdue.totals.brokenPromises === 1 ? "" : "s"} missed` : ""}. The longest overdue is first.
              </p>
            )}
            <ul className="divide-y divide-border rounded-lg border border-border bg-surface">
              {overdue?.rows.map((r) => (
                <li key={r.id} className="space-y-2 p-3 text-sm">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold">
                        {r.school.name} <span className="whitespace-nowrap font-mono text-xs text-secondary-500">{r.invoiceNumber}</span>
                      </p>
                      <p className="text-xs text-secondary-500">
                        due {r.dueDate} · <span className="text-red-400">{r.daysLate} {r.daysLate === 1 ? "day" : "days"} late</span> · {r.school.contactName ? `${r.school.contactName} ` : ""}{r.school.phone}
                      </p>
                      <p className="mt-1 flex flex-wrap gap-2 text-xs">
                        {r.disputed && <span className="rounded bg-red-950 px-2 py-0.5 text-red-300">Disputed: {r.disputeNote}</span>}
                        {r.expectedPaymentDate && <span className={`rounded px-2 py-0.5 ${r.promiseBroken ? "bg-red-950 text-red-300" : "bg-blue-900 text-blue-200"}`}>{r.promiseBroken ? "Promised" : "Promises to pay on"} {r.expectedPaymentDate}{r.promiseBroken ? " - missed" : ""}</span>}
                        {r.responsibleId && <span className="rounded bg-secondary-500/20 px-2 py-0.5">Following up: {staff.find((x) => x.id === r.responsibleId)?.user.fullName ?? "staff"}</span>}
                      </p>
                      {r.note && <p className="mt-1 text-xs text-secondary-600">Note: {r.note}</p>}
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="shrink-0 whitespace-nowrap font-mono text-base font-bold">{kes(r.balance)}</p>
                      <p className="mt-1 flex justify-end gap-3 text-xs">
                        <Link href={`/school-print/invoice/${r.id}`} target="_blank" className="text-primary-600 hover:underline">Invoice</Link>
                        {canEdit && (
                          <button
                            onClick={() => {
                              setChaseId(chaseId === r.id ? null : r.id);
                              setChase({ expected: r.expectedPaymentDate ?? "", disputed: r.disputed, disputeNote: r.disputeNote ?? "", note: r.note ?? "", responsibleId: r.responsibleId ?? "" });
                            }}
                            className="text-primary-600 hover:underline"
                          >
                            {chaseId === r.id ? "Close" : "Update follow-up"}
                          </button>
                        )}
                      </p>
                    </div>
                  </div>
                  {chaseId === r.id && canEdit && (
                    <div className="space-y-3 rounded-md border border-border p-3">
                      <div className="grid gap-3 sm:grid-cols-2">
                        <label>
                          They promised to pay on
                          <input type="date" value={chase.expected} onChange={(e) => setChase({ ...chase, expected: e.target.value })} className={field} />
                        </label>
                        <label>
                          Who is following it up?
                          <select value={chase.responsibleId} onChange={(e) => setChase({ ...chase, responsibleId: e.target.value })} className={field}>
                            <option value="">Nobody yet</option>
                            {staff.map((x) => (
                              <option key={x.id} value={x.id}>{x.user.fullName}</option>
                            ))}
                          </select>
                        </label>
                      </div>
                      <label className="flex items-center gap-2">
                        <input type="checkbox" checked={chase.disputed} onChange={(e) => setChase({ ...chase, disputed: e.target.checked })} />
                        The school disputes this invoice
                      </label>
                      {chase.disputed && (
                        <label className="block">
                          What do they say is wrong?
                          <input maxLength={500} value={chase.disputeNote} onChange={(e) => setChase({ ...chase, disputeNote: e.target.value })} className={field} />
                        </label>
                      )}
                      <label className="block">
                        Note <span className="text-secondary-500">(e.g. who you spoke to, what they said)</span>
                        <textarea rows={2} maxLength={500} value={chase.note} onChange={(e) => setChase({ ...chase, note: e.target.value })} className={field} />
                      </label>
                      <button
                        disabled={busy || (chase.disputed && chase.disputeNote.trim().length < 3)}
                        onClick={async () => {
                          setBusy(true);
                          setError(null);
                          try {
                            await apiPatch(`/school-supplier/invoices/${r.id}/follow-up`, {
                              expectedPaymentDate: chase.expected || null,
                              disputed: chase.disputed,
                              disputeNote: chase.disputed ? chase.disputeNote.trim() : "",
                              note: chase.note.trim(),
                              responsibleId: chase.responsibleId,
                            });
                            setNotice("Follow-up saved.");
                            setChaseId(null);
                            await load();
                          } catch (err) {
                            setError(err instanceof ApiError ? err.message : "Could not save it.");
                          } finally {
                            setBusy(false);
                          }
                        }}
                        className="rounded-md bg-primary-600 px-4 py-2 font-semibold text-white hover:bg-primary-700 disabled:opacity-50"
                      >
                        Save
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}

        {tab === "invoices" && (
          <section>
            {invoices && invoices.length === 0 && <p className="rounded-lg border border-border bg-surface p-4 text-sm text-secondary-500">No invoices yet. They are made when you deliver an order.</p>}
            <ul className="divide-y divide-border rounded-lg border border-border bg-surface">
              {invoices?.map((i) => (
                <li key={i.id} className="flex items-start justify-between gap-3 p-3 text-sm">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">
                      {i.school.name} <span className="whitespace-nowrap font-mono text-xs text-secondary-500">{i.invoiceNumber}</span>
                      {i.isOpening && <span className="ml-1 rounded bg-warning-50 px-1.5 py-0.5 text-xs font-normal text-warning-700">Opening balance</span>}
                      {i.bounceFee && <span className="ml-1 rounded bg-warning-50 px-1.5 py-0.5 text-xs font-normal text-warning-700">Bounced cheque fee</span>}
                    </p>
                    <p className="text-xs text-secondary-500">
                      Issued {i.issueDate} · due {i.dueDate}
                      {i.status !== "PAID" && i.status !== "VOID" && i.dueDate < todayKey ? <span className="ml-1 text-red-400">late</span> : null}
                    </p>
                    <p className="mt-1 flex gap-4 text-xs">
                      <Link href={`/school-print/invoice/${i.id}`} target="_blank" className="text-primary-600 hover:underline">Print</Link>
                      {canEdit && i.status === "ISSUED" && i.creditAmount === 0 && <button onClick={() => void voidInvoice(i)} className="text-error-600 hover:underline">Cancel invoice</button>}
                      {canEdit && i.status !== "VOID" && <button onClick={() => void openCredit(i)} className="text-primary-600 hover:underline">Credit note</button>}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <span className={`rounded px-2 py-0.5 text-xs ${INVOICE_TONE[i.status]}`}>{INVOICE_LABEL[i.status]}</span>
                    <p className="mt-1 font-mono font-semibold">{kes(i.total)}</p>
                    {i.status !== "VOID" && (i.amountPaid > 0 || i.creditAmount > 0) && <p className="text-xs text-secondary-500">{i.amountPaid > 0 ? `paid ${kes(i.amountPaid)} · ` : ""}{i.creditAmount > 0 ? `credited ${kes(i.creditAmount)} · ` : ""}owes {kes(i.balance)}</p>}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        {creditFor && (
          <section className="space-y-3 rounded-lg border border-primary-600 bg-surface p-4 text-sm">
            <h2 className="font-semibold">Credit note on {creditFor.invoice.invoiceNumber} - {creditFor.invoice.school.name}</h2>
            <p className="text-xs text-secondary-500">Enter how many of each item to credit. It takes that off what the school owes. The invoice still stands at {kes(creditFor.remaining)}.</p>
            <table className="w-full">
              <thead>
                <tr className="text-left text-xs uppercase text-secondary-500">
                  <th className="py-1">Item</th>
                  <th className="py-1 text-right">Invoiced</th>
                  <th className="py-1 text-right">Already credited</th>
                  <th className="py-1 text-right">Credit now</th>
                </tr>
              </thead>
              <tbody>
                {creditFor.lines.map((l) => (
                  <tr key={l.invoiceLineId} className="border-t border-border">
                    <td className="py-1">{l.description}</td>
                    <td className="py-1 text-right">{l.invoiced}</td>
                    <td className="py-1 text-right">{l.credited || "-"}</td>
                    <td className="py-1 text-right">
                      <input type="number" min={0} max={l.available} step="any" disabled={l.available <= 0} value={creditQty[l.invoiceLineId] ?? ""} onChange={(e) => setCreditQty((q) => ({ ...q, [l.invoiceLineId]: e.target.value }))} className="w-24 rounded-md border border-border bg-surface p-1 text-right" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="grid gap-3 sm:grid-cols-2">
              <label>
                Reason
                <select value={creditReason} onChange={(e) => setCreditReason(e.target.value)} className={field}>
                  {REASONS.map(([k, l]) => (
                    <option key={k} value={k}>{l}</option>
                  ))}
                </select>
              </label>
              <label>
                Note <span className="text-secondary-500">(optional)</span>
                <input maxLength={300} value={creditNoteText} onChange={(e) => setCreditNoteText(e.target.value)} className={field} />
              </label>
            </div>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={cameBack} onChange={(e) => setCameBack(e.target.checked)} />
              The goods came back to us - put them back in stock
            </label>
            {cameBack && branches.length > 1 && (
              <label className="block">
                Back into which branch?
                <select value={creditBranch} onChange={(e) => setCreditBranch(e.target.value)} className={field}>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </select>
              </label>
            )}
            <div className="flex gap-2">
              <button disabled={busy || !creditFor.lines.some((l) => Number(creditQty[l.invoiceLineId] ?? 0) > 0) || (cameBack && !creditBranch)} onClick={() => void makeCredit()} className="rounded-md bg-primary-600 px-4 py-2 font-semibold text-white hover:bg-primary-700 disabled:opacity-50">
                {busy ? "Saving..." : "Make credit note"}
              </button>
              <button onClick={() => setCreditFor(null)} className="rounded-md border border-border px-4 py-2 hover:bg-secondary-500/10">Cancel</button>
            </div>
          </section>
        )}

        {tab === "tax" && (
          <section className="space-y-3">
            {wht && (
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="rounded-lg border border-border bg-surface p-3">
                  <p className="text-xs text-secondary-500">Withheld by schools</p>
                  <p className="font-mono text-base font-bold sm:text-lg">{kes(wht.totals.withheld)}</p>
                </div>
                <div className="rounded-lg border border-border bg-surface p-3">
                  <p className="text-xs text-secondary-500">With a certificate</p>
                  <p className="font-mono text-base font-bold sm:text-lg text-green-400">{kes(wht.totals.withCertificate)}</p>
                </div>
                <div className="rounded-lg border border-border bg-surface p-3">
                  <p className="text-xs text-secondary-500">Waiting for a certificate</p>
                  <p className="font-mono text-base font-bold sm:text-lg text-red-400">{kes(wht.totals.withoutCertificate)}</p>
                </div>
              </div>
            )}
            <p className="text-sm text-secondary-500">Tax a school keeps back when it pays is paid to KRA by the school. It sends you a certificate, which you keep to claim the tax against your own income tax. Record each certificate here when it comes.</p>
            {wht && wht.rows.length === 0 && <p className="rounded-lg border border-border bg-surface p-4 text-sm text-secondary-500">No tax has been withheld yet. When a school pays, tick &quot;the school also kept back withholding tax&quot; on the payment.</p>}
            <ul className="divide-y divide-border rounded-lg border border-border bg-surface">
              {wht?.rows.map((r) => (
                <li key={r.id} className="flex items-start justify-between gap-3 p-3 text-sm">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">
                      {r.school.name} <span className="whitespace-nowrap font-mono text-xs text-secondary-500">{r.receiptNumber}</span>
                    </p>
                    <p className="text-xs text-secondary-500">Withheld {r.receivedOn}</p>
                    <p className="mt-1 flex flex-wrap items-center gap-3 text-xs">
                      {r.certificate === "RECEIVED" ? (
                        <span className="rounded bg-green-900 px-2 py-0.5 text-green-200">Certificate {r.certificateNumber}</span>
                      ) : r.certificate === "MISSING" ? (
                        <span className="rounded bg-red-950 px-2 py-0.5 text-red-300">Certificate missing - {r.daysWaiting} days</span>
                      ) : (
                        <span className="rounded bg-amber-900 px-2 py-0.5 text-amber-200">Certificate expected</span>
                      )}
                      {canEdit && (
                        <button
                          onClick={async () => {
                            const n = window.prompt("The school's withholding certificate number:", r.certificateNumber ?? "");
                            if (!n || n.trim().length < 2) return;
                            try {
                              await apiPatch(`/school-supplier/payments/${r.id}/certificate`, { certificateNumber: n.trim() });
                              setNotice("Certificate recorded.");
                              await load();
                            } catch (err) {
                              setError(err instanceof ApiError ? err.message : "Could not record it.");
                            }
                          }}
                          className="text-primary-600 hover:underline"
                        >
                          {r.certificate === "RECEIVED" ? "Change the number" : "Certificate received"}
                        </button>
                      )}
                    </p>
                  </div>
                  <p className="shrink-0 whitespace-nowrap font-mono font-semibold">{kes(r.amount)}</p>
                </li>
              ))}
            </ul>
          </section>
        )}

        {tab === "retention" && (
          <section className="space-y-3">
            {ret && (
              <div className="grid grid-cols-2 gap-3 text-center sm:grid-cols-4">
                <div className="rounded-lg border border-border bg-surface p-3">
                  <p className="text-xs text-secondary-500">Held back by schools</p>
                  <p className="font-mono text-base font-bold sm:text-lg">{kes(ret.totals.held)}</p>
                </div>
                <div className="rounded-lg border border-border bg-surface p-3">
                  <p className="text-xs text-secondary-500">Ready to ask for</p>
                  <p className="font-mono text-base font-bold sm:text-lg text-amber-400">{kes(ret.totals.dueForRelease)}</p>
                </div>
                <div className="rounded-lg border border-border bg-surface p-3">
                  <p className="text-xs text-secondary-500">Disputed</p>
                  <p className="font-mono text-base font-bold sm:text-lg text-red-400">{kes(ret.totals.disputed)}</p>
                </div>
                <div className="rounded-lg border border-border bg-surface p-3">
                  <p className="text-xs text-secondary-500">Released so far</p>
                  <p className="font-mono text-base font-bold sm:text-lg text-green-400">{kes(ret.totals.released)}</p>
                </div>
              </div>
            )}
            <p className="text-sm text-secondary-500">Retention is the share of an invoice a school keeps back until a date (for example after a defects period). It is owed to you but not yet due, so it does not count as overdue. When the school releases it, press &quot;Released&quot; and it becomes due to be paid.</p>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={retShowAll} onChange={(e) => setRetShowAll(e.target.checked)} /> Show released ones too
            </label>
            {ret && ret.rows.filter((r) => retShowAll || r.held > 0).length === 0 && <p className="rounded-lg border border-border bg-surface p-4 text-sm text-secondary-500">Nothing is held back. Set a retention percentage on a school or a contract and it will be held from the next delivery.</p>}
            <ul className="divide-y divide-border rounded-lg border border-border bg-surface">
              {ret?.rows
                .filter((r) => retShowAll || r.held > 0)
                .map((r) => (
                  <li key={r.invoiceId} className="space-y-1 p-3 text-sm">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold">
                          {r.school.name} <span className="whitespace-nowrap font-mono text-xs text-secondary-500">{r.invoiceNumber}</span>
                          {r.contract && <span className="ml-2 text-xs text-secondary-500">{r.contract.contractNumber}</span>}
                        </p>
                        <p className="text-xs text-secondary-500">
                          {r.expectedReleaseDate ? `Expected ${r.expectedReleaseDate}` : "No release date"}
                          {r.state === "DUE_FOR_RELEASE" && r.daysLate > 0 ? ` - ${r.daysLate} days past` : ""}
                          {r.requestedAt ? " · release asked for" : ""}
                        </p>
                        <p className="mt-1 text-xs">
                          {r.state === "HELD" && <span className="rounded bg-secondary-500/20 px-2 py-0.5">Held</span>}
                          {r.state === "DUE_FOR_RELEASE" && <span className="rounded bg-amber-900 px-2 py-0.5 text-amber-200">Ready to ask for</span>}
                          {r.state === "DISPUTED" && <span className="rounded bg-red-950 px-2 py-0.5 text-red-300">Disputed: {r.disputeNote}</span>}
                          {r.state === "RELEASED" && <span className="rounded bg-green-900 px-2 py-0.5 text-green-200">Released</span>}
                          {r.note && <span className="ml-2 text-secondary-500">{r.note}</span>}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="shrink-0 whitespace-nowrap font-mono font-semibold">{kes(r.held)}</p>
                        <p className="text-xs text-secondary-500">of {kes(r.retained)} held</p>
                      </div>
                    </div>
                    {canEdit && r.held > 0 && (
                      <p className="flex flex-wrap gap-3 text-xs">
                        <button
                          onClick={async () => {
                            const v = window.prompt(`How much has the school released? (up to ${r.held.toFixed(2)})`, r.held.toFixed(2));
                            if (!v) return;
                            try {
                              await apiPost(`/school-supplier/retention/${r.invoiceId}/release`, { amount: Number(v) });
                              setNotice("Released: it is now due to be paid.");
                              await load();
                            } catch (err) {
                              setError(err instanceof ApiError ? err.message : "Could not release it.");
                            }
                          }}
                          className="text-primary-600 hover:underline"
                        >
                          Released
                        </button>
                        <button
                          onClick={async () => {
                            try {
                              await apiPost(`/school-supplier/retention/${r.invoiceId}/requested`, {});
                              setNotice("Noted that you asked for it.");
                              await load();
                            } catch (err) {
                              setError(err instanceof ApiError ? err.message : "Could not save that.");
                            }
                          }}
                          className="text-primary-600 hover:underline"
                        >
                          I asked the school
                        </button>
                        <button
                          onClick={async () => {
                            const d = window.prompt("New expected release date (YYYY-MM-DD):", r.expectedReleaseDate ?? "");
                            if (!d) return;
                            try {
                              await apiPatch(`/school-supplier/retention/${r.invoiceId}`, { expectedReleaseDate: d });
                              await load();
                            } catch (err) {
                              setError(err instanceof ApiError ? err.message : "Could not change the date.");
                            }
                          }}
                          className="text-primary-600 hover:underline"
                        >
                          Change the date
                        </button>
                        <button
                          onClick={async () => {
                            try {
                              if (r.disputed) {
                                await apiPatch(`/school-supplier/retention/${r.invoiceId}`, { disputed: false });
                              } else {
                                const n = window.prompt("What is the dispute about?");
                                if (!n || n.trim().length < 2) return;
                                await apiPatch(`/school-supplier/retention/${r.invoiceId}`, { disputed: true, disputeNote: n.trim() });
                              }
                              await load();
                            } catch (err) {
                              setError(err instanceof ApiError ? err.message : "Could not save that.");
                            }
                          }}
                          className="text-primary-600 hover:underline"
                        >
                          {r.disputed ? "Clear the dispute" : "Mark as disputed"}
                        </button>
                      </p>
                    )}
                  </li>
                ))}
            </ul>
          </section>
        )}

        {tab === "baddebts" && (
          <section className="space-y-4">
            {bd && (
              <div className="grid grid-cols-2 gap-3 text-center sm:grid-cols-4">
                <div className="rounded-lg border border-border bg-surface p-3">
                  <p className="text-xs text-secondary-500">Set aside for bad debts</p>
                  <p className="font-mono text-base font-bold sm:text-lg">{kes(bd.provision.total)}</p>
                </div>
                <div className="rounded-lg border border-border bg-surface p-3">
                  <p className="text-xs text-secondary-500">Overdue</p>
                  <p className="font-mono text-base font-bold sm:text-lg text-amber-400">{kes(bd.provision.overdue)}</p>
                </div>
                <div className="rounded-lg border border-border bg-surface p-3">
                  <p className="text-xs text-secondary-500">Written off so far</p>
                  <p className="font-mono text-base font-bold sm:text-lg text-red-400">{kes(bd.writtenOffToDate)}</p>
                </div>
                <div className="rounded-lg border border-border bg-surface p-3">
                  <p className="text-xs text-secondary-500">Waiting for approval</p>
                  <p className="font-mono text-base font-bold sm:text-lg">{bd.pendingWriteOffs}</p>
                </div>
              </div>
            )}
            <p className="text-sm text-secondary-500">The amount set aside is an estimate: a share of what is overdue, bigger the later it is. It is worked out from your invoices as they stand; press &quot;Record it&quot; each month end to keep a history. A write-off takes a debt you will not get back off what the school owes, and shows as a loss in the Profit screen.</p>

            {bd && (
              <div className="overflow-x-auto rounded-lg border border-border bg-surface">
                <table className="w-full min-w-[30rem] text-sm">
                  <thead className="border-b border-border text-left text-xs text-secondary-500">
                    <tr>
                      <th className="p-2">How late</th>
                      <th className="p-2 text-right">Overdue</th>
                      <th className="p-2 text-right">Set aside</th>
                      <th className="p-2 text-right">Amount set aside</th>
                    </tr>
                  </thead>
                  <tbody>
                    {bd.provision.byBand.map((b) => (
                      <tr key={b.band} className="border-b border-border/60 last:border-0">
                        <td className="p-2">{b.label}</td>
                        <td className="p-2 text-right font-mono">{kes(b.amount)}</td>
                        <td className="p-2 text-right font-mono">{b.rate}%</td>
                        <td className="p-2 text-right font-mono font-semibold">{kes(b.provision)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {canEdit && (
              <div className="flex flex-wrap gap-3 text-sm">
                <button
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await apiPost("/school-supplier/bad-debts/provision", {});
                      setNotice("Recorded.");
                      await load();
                    } catch (err) {
                      setError(err instanceof ApiError ? err.message : "Could not record it.");
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="rounded-md border border-border px-3 py-1.5 hover:bg-secondary-500/10 disabled:opacity-50"
                >
                  Record it
                </button>
                {session?.role === "OWNER" && bd && (
                  <button
                    onClick={() => setBdRules({ rate1To30: String(bd.settings.rates.D1_30), rate31To60: String(bd.settings.rates.D31_60), rate61To90: String(bd.settings.rates.D61_90), rate91To180: String(bd.settings.rates.D91_180), rateOver180: String(bd.settings.rates.D181_PLUS), approvalThreshold: String(bd.settings.approvalThreshold) })}
                    className="rounded-md border border-border px-3 py-1.5 hover:bg-secondary-500/10"
                  >
                    Change the rates
                  </button>
                )}
                <button onClick={() => setWoForm({ invoiceId: "", amount: "", reason: "" })} className="rounded-md bg-primary-600 px-3 py-1.5 font-semibold text-white hover:bg-primary-700">
                  Write off a debt
                </button>
              </div>
            )}

            {bdRules && (
              <div className="space-y-3 rounded-lg border border-border bg-surface p-4 text-sm">
                <p className="font-semibold">What share of each overdue amount is set aside</p>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                  {(
                    [
                      ["rate1To30", "1-30 days (%)"],
                      ["rate31To60", "31-60 days (%)"],
                      ["rate61To90", "61-90 days (%)"],
                      ["rate91To180", "91-180 days (%)"],
                      ["rateOver180", "Over 180 days (%)"],
                    ] as const
                  ).map(([k, label]) => (
                    <label key={k}>
                      {label}
                      <input type="number" min={0} max={100} step="0.01" value={bdRules[k]} onChange={(e) => setBdRules({ ...bdRules, [k]: e.target.value })} className="mt-1 w-full rounded-md border border-border bg-background p-2" />
                    </label>
                  ))}
                </div>
                <label className="block">
                  A write-off of this much (KES) or more needs a second person to approve it
                  <input type="number" min={0} step="0.01" value={bdRules.approvalThreshold} onChange={(e) => setBdRules({ ...bdRules, approvalThreshold: e.target.value })} className="mt-1 w-full max-w-xs rounded-md border border-border bg-background p-2" />
                </label>
                <div className="flex gap-2">
                  <button
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        await apiPut("/school-supplier/bad-debts/settings", {
                          rate1To30: Number(bdRules.rate1To30),
                          rate31To60: Number(bdRules.rate31To60),
                          rate61To90: Number(bdRules.rate61To90),
                          rate91To180: Number(bdRules.rate91To180),
                          rateOver180: Number(bdRules.rateOver180),
                          approvalThreshold: Number(bdRules.approvalThreshold),
                        });
                        setBdRules(null);
                        setNotice("Saved.");
                        await load();
                      } catch (err) {
                        setError(err instanceof ApiError ? err.message : "Could not save.");
                      } finally {
                        setBusy(false);
                      }
                    }}
                    className="rounded-md bg-primary-600 px-4 py-2 font-semibold text-white hover:bg-primary-700 disabled:opacity-50"
                  >
                    Save
                  </button>
                  <button onClick={() => setBdRules(null)} className="rounded-md border border-border px-4 py-2 hover:bg-secondary-500/10">Cancel</button>
                </div>
              </div>
            )}

            {woForm && (
              <div className="space-y-3 rounded-lg border border-border bg-surface p-4 text-sm">
                <p className="font-semibold">Write off a debt</p>
                <label className="block">
                  Which invoice?
                  <select value={woForm.invoiceId} onChange={(e) => setWoForm({ ...woForm, invoiceId: e.target.value })} className="mt-1 w-full rounded-md border border-border bg-background p-2">
                    <option value="">Choose...</option>
                    {overdue?.rows.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.school.name} - {r.invoiceNumber} - owes {kes(r.balance)} ({r.daysLate} days late)
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  How much? <span className="text-secondary-500">(blank = all that is owed)</span>
                  <input type="number" min={0} step="0.01" value={woForm.amount} onChange={(e) => setWoForm({ ...woForm, amount: e.target.value })} className="mt-1 w-full max-w-xs rounded-md border border-border bg-background p-2" />
                </label>
                <label className="block">
                  Why?
                  <input value={woForm.reason} onChange={(e) => setWoForm({ ...woForm, reason: e.target.value })} className="mt-1 w-full rounded-md border border-border bg-background p-2" />
                </label>
                <div className="flex gap-2">
                  <button
                    disabled={busy || !woForm.invoiceId || woForm.reason.trim().length < 5}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        const w = await apiPost<{ status: string }>("/school-supplier/write-offs", {
                          invoiceId: woForm.invoiceId,
                          amount: woForm.amount === "" ? undefined : Number(woForm.amount),
                          reason: woForm.reason.trim(),
                        });
                        setWoForm(null);
                        setNotice(w.status === "PENDING" ? "Asked for. Another person must approve it before it takes effect." : "Written off.");
                        await load();
                      } catch (err) {
                        setError(err instanceof ApiError ? err.message : "Could not write it off.");
                      } finally {
                        setBusy(false);
                      }
                    }}
                    className="rounded-md bg-primary-600 px-4 py-2 font-semibold text-white hover:bg-primary-700 disabled:opacity-50"
                  >
                    Write it off
                  </button>
                  <button onClick={() => setWoForm(null)} className="rounded-md border border-border px-4 py-2 hover:bg-secondary-500/10">Cancel</button>
                </div>
              </div>
            )}

            {writeOffs.length > 0 && (
              <div>
                <p className="mb-1 text-xs uppercase text-secondary-500">Write-offs</p>
                <ul className="divide-y divide-border rounded-lg border border-border bg-surface">
                  {writeOffs.map((w) => (
                    <li key={w.id} className="space-y-1 p-3 text-sm">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold">
                            {w.school.name} <span className="whitespace-nowrap font-mono text-xs text-secondary-500">{w.invoice.invoiceNumber}</span>
                          </p>
                          <p className="text-xs text-secondary-500">
                            {w.reason} · asked by {w.requestedByName ?? "-"}
                            {w.decidedByName ? ` · dealt with by ${w.decidedByName}` : ""}
                          </p>
                          {w.overrideReason && <p className="text-xs text-amber-300">Approved by the person who asked: {w.overrideReason}</p>}
                          {w.reversalReason && <p className="text-xs text-secondary-500">Put back: {w.reversalReason}</p>}
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="shrink-0 whitespace-nowrap font-mono font-semibold">{kes(w.amount)}</p>
                          <p className="text-xs">
                            {w.status === "PENDING" && <span className="rounded bg-amber-900 px-2 py-0.5 text-amber-200">Waiting for approval</span>}
                            {w.status === "APPROVED" && <span className="rounded bg-red-950 px-2 py-0.5 text-red-300">Written off</span>}
                            {w.status === "REJECTED" && <span className="rounded bg-secondary-500/20 px-2 py-0.5">Turned down</span>}
                            {w.status === "REVERSED" && <span className="rounded bg-green-900 px-2 py-0.5 text-green-200">Put back</span>}
                          </p>
                        </div>
                      </div>
                      {canEdit && w.status === "PENDING" && (
                        <p className="flex gap-3 text-xs">
                          <button
                            onClick={async () => {
                              try {
                                await apiPost(`/school-supplier/write-offs/${w.id}/approve`, {});
                              } catch (err) {
                                if (err instanceof ApiError && err.status === 403 && session?.role === "OWNER") {
                                  const why = window.prompt("You asked for this one yourself. Why can nobody else approve it? (It will be recorded.)");
                                  if (!why) return;
                                  try {
                                    await apiPost(`/school-supplier/write-offs/${w.id}/approve`, { overrideReason: why.trim() });
                                  } catch (err2) {
                                    setError(err2 instanceof ApiError ? err2.message : "Could not approve it.");
                                    return;
                                  }
                                } else {
                                  setError(err instanceof ApiError ? err.message : "Could not approve it.");
                                  return;
                                }
                              }
                              setNotice("Approved: it is written off.");
                              await load();
                            }}
                            className="text-primary-600 hover:underline"
                          >
                            Approve
                          </button>
                          <button
                            onClick={async () => {
                              try {
                                await apiPost(`/school-supplier/write-offs/${w.id}/reject`, {});
                                await load();
                              } catch (err) {
                                setError(err instanceof ApiError ? err.message : "Could not turn it down.");
                              }
                            }}
                            className="text-primary-600 hover:underline"
                          >
                            Turn down
                          </button>
                        </p>
                      )}
                      {session?.role === "OWNER" && w.status === "APPROVED" && (
                        <p className="text-xs">
                          <button
                            onClick={async () => {
                              const why = window.prompt("Why is it being put back? (for example the school paid)");
                              if (!why || why.trim().length < 5) return;
                              try {
                                await apiPost(`/school-supplier/write-offs/${w.id}/reverse`, { reason: why.trim() });
                                setNotice("Put back: the school owes it again.");
                                await load();
                              } catch (err) {
                                setError(err instanceof ApiError ? err.message : "Could not put it back.");
                              }
                            }}
                            className="text-primary-600 hover:underline"
                          >
                            Put it back
                          </button>
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {bd && bd.history.length > 0 && (
              <div>
                <p className="mb-1 text-xs uppercase text-secondary-500">Recorded provisions</p>
                <ul className="divide-y divide-border rounded-lg border border-border bg-surface text-sm">
                  {bd.history.map((h) => (
                    <li key={h.id} className="flex flex-wrap items-center justify-between gap-2 p-2">
                      <span>
                        {h.asOf} <span className="text-xs text-secondary-500">{h.byName ?? ""} {h.note ?? ""}</span>
                      </span>
                      <span className="font-mono">
                        {kes(h.amount)} <span className="text-xs text-secondary-500">(was {kes(h.previous)})</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        )}

        {tab === "credits" && (
          <section>
            {creditNotes && creditNotes.length === 0 && <p className="rounded-lg border border-border bg-surface p-4 text-sm text-secondary-500">No credit notes yet. To credit goods a school sent back, open Invoices and press &quot;Credit note&quot; on the invoice.</p>}
            <ul className="divide-y divide-border rounded-lg border border-border bg-surface">
              {creditNotes?.map((c) => (
                <li key={c.id} className="flex items-start justify-between gap-3 p-3 text-sm">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">
                      {c.school.name} <span className="whitespace-nowrap font-mono text-xs text-secondary-500">{c.creditNumber}</span>
                    </p>
                    <p className="text-xs text-secondary-500">
                      {c.issueDate} · against {c.invoice.invoiceNumber} · {c.reasonText}
                      {c.restocked ? " · goods back in stock" : ""}
                    </p>
                    <p className="mt-1 text-xs">
                      <Link href={`/school-print/credit-note/${c.id}`} target="_blank" className="text-primary-600 hover:underline">Print</Link>
                    </p>
                  </div>
                  <p className="shrink-0 whitespace-nowrap font-mono font-semibold">{kes(c.total)}</p>
                </li>
              ))}
            </ul>
          </section>
        )}

        {tab === "payments" && (
          <section>
            {payments && payments.length === 0 && <p className="rounded-lg border border-border bg-surface p-4 text-sm text-secondary-500">No payments recorded yet.</p>}
            <ul className="divide-y divide-border rounded-lg border border-border bg-surface">
              {payments?.map((p) => (
                <li key={p.id} className="p-3 text-sm">
                  <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">
                      {p.school.name} <span className="whitespace-nowrap font-mono text-xs text-secondary-500">{p.receiptNumber}</span>
                    </p>
                    <p className="text-xs text-secondary-500">
                      {p.receivedOn} · {METHODS.find(([k]) => k === p.method)?.[1] ?? p.method}
                      {p.reference ? ` ${p.reference}` : ""}
                    </p>
                    {p.status === "BOUNCED" && <p className="text-xs text-red-400">Did not clear: {p.bounceReason}</p>}
                    <p className="mt-1 flex gap-4 text-xs">
                      <Link href={`/school-print/receipt/${p.id}`} target="_blank" className="text-primary-600 hover:underline">Print receipt</Link>
                      {canEdit && p.status === "RECEIVED" && p.method !== "WITHHOLDING_TAX" && bounceFor?.id !== p.id && (
                        <button onClick={() => setBounceFor({ id: p.id, reason: "", bankCharge: "", fee: "" })} className="text-error-600 hover:underline">
                          Did not clear
                        </button>
                      )}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className={`whitespace-nowrap font-mono font-semibold ${p.status === "BOUNCED" ? "text-secondary-500 line-through" : ""}`}>{kes(p.amount)}</p>
                    {p.status === "RECEIVED" && p.onAccount > 0 && <p className="text-xs text-green-400">{kes(p.onAccount)} kept as credit</p>}
                  </div>
                  </div>
                    {bounceFor?.id === p.id && (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void bounce(p);
                        }}
                        className="mt-2 grid max-w-xl gap-2 rounded-md border border-error-600/40 p-3 sm:grid-cols-2"
                      >
                        <label className="text-sm sm:col-span-2">
                          Why did it not clear?
                          <input required minLength={3} maxLength={200} value={bounceFor.reason} onChange={(e) => setBounceFor({ ...bounceFor, reason: e.target.value })} placeholder="e.g. Returned - insufficient funds" className={field} />
                        </label>
                        <label className="text-sm">
                          What the bank charged you (KES) <span className="text-secondary-500">(optional)</span>
                          <input type="number" inputMode="decimal" min={0} step="0.01" value={bounceFor.bankCharge} onChange={(e) => setBounceFor({ ...bounceFor, bankCharge: e.target.value })} className={field} />
                          <span className="text-xs text-secondary-500">Recorded under Expenses as a bank charge.</span>
                        </label>
                        <label className="text-sm">
                          Charge the school a fee (KES) <span className="text-secondary-500">(optional)</span>
                          <input type="number" inputMode="decimal" min={0} step="0.01" value={bounceFor.fee} onChange={(e) => setBounceFor({ ...bounceFor, fee: e.target.value })} className={field} />
                          <span className="text-xs text-secondary-500">Added to the school&apos;s account as its own invoice.</span>
                        </label>
                        <p className="text-xs text-secondary-500 sm:col-span-2">
                          {kes(p.amount)} will be owing again on the invoices this receipt paid, and {p.school.name} is sent a message saying the cheque was returned unpaid.
                        </p>
                        <div className="flex gap-2 sm:col-span-2">
                          <button type="submit" disabled={busy} className="rounded-md bg-error-600 px-3 py-2 text-sm font-medium text-white disabled:opacity-50">
                            {busy ? "Saving..." : "Mark as not cleared"}
                          </button>
                          <button type="button" onClick={() => setBounceFor(null)} className="rounded-md border border-border px-3 py-2 text-sm">
                            Cancel
                          </button>
                        </div>
                      </form>
                    )}
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
    </div>
  );
}
