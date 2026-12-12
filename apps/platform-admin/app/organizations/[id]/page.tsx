"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { apiGet, apiPatch, ApiError } from "../../../lib/api";
import { ChangePlan } from "./change-plan";
import { AgreedPrice } from "./agreed-price";
import { ExtraTill } from "./extra-till";
import { SchoolExtras } from "./school-extras";
import { BillingChoice } from "./billing-choice";
import { getSession, type Session } from "../../../lib/auth";
import { Nav } from "../../../components/nav";
import { Badge } from "@zaroda/ui";
import { MarketingTeamCard } from "./marketing-team-card";
import { TrialEnd, type Trial } from "./trial-end";

interface Branch {
  id: string;
  name: string;
  county: string | null;
  subCounty: string | null;
}

interface OrgUserRow {
  id: string;
  role: string;
  isActive: boolean;
  user: { fullName: string; email: string };
}

interface SubscriptionPayment {
  id: string;
  amount: string;
  method: string;
  reference: string | null;
  paidAt: string;
}

interface Subscription {
  id: string;
  currentPeriodEnd: string;
  graceDays: number;
  isTrial: boolean;
  manuallySuspended: boolean;
  status: "TRIAL" | "ACTIVE" | "GRACE" | "SUSPENDED";
  plan: { name: string; tier: string; priceKes: string; minPriceKes: string | null; maxDevices: number; maxExtraTills: number; maxExtraBranches?: number; extraTillAnnualKes?: string; extraBranchAnnualKes?: string; billingCycle?: string; annualPriceKes?: string | null; instalmentCount?: number | null; instalmentKes?: string | null };
  billingChoice: string;
  agreedPriceKes: string | null;
  extraTillPriceKes: number;
  bill?: { amount: number; label: string };
  /** The price this business pays a month: its till price for every till, extra till included. */
  monthlyPriceKes: number;
  /** One till a month (agreed price, else the plan's). */
  tillPriceKes: number;
  extraTills: number;
  extraBranches?: number;
  payments: SubscriptionPayment[];
}

interface OrganizationDetail {
  id: string;
  name: string;
  salesAgentId: string | null;
  industryType: string;
  trial?: Trial;
  country: string;
  baseCurrency: string;
  kraPin: string | null;
  vatRegistered: boolean;
  isActive: boolean;
  deactivatedAt: string | null;
  createdAt: string;
  branchCount: number;
  orgUserCount: number;
  saleCount: number;
  branches: Branch[];
  orgUsers: OrgUserRow[];
  subscription: Subscription | null;
  onlineStore: OnlineStoreSummary;
}

interface OnlineStoreSummary {
  addonActive: boolean;
  commissionRate: number | null;
  effectiveCommissionRate: number;
  isPublished: boolean;
  slug: string | null;
  displayName: string | null;
  tumaConnected: boolean;
}

const STATUS_VARIANT: Record<string, "primary" | "success" | "warning" | "error" | "neutral"> = {
  TRIAL: "primary",
  ACTIVE: "success",
  GRACE: "warning",
  SUSPENDED: "error",
};

const INDUSTRY_TYPES = ["RETAIL", "RESTAURANT", "SALON", "RENTAL", "SCHOOL_SUPPLIER", "UNIFORM_MAKER", "HOTEL", "MANUFACTURING", "SERVICE"] as const;

export default function OrganizationDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [session, setSessionState] = useState<Session | null>(null);
  const [org, setOrg] = useState<OrganizationDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [togglingSuspend, setTogglingSuspend] = useState(false);

  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState("");
  const [editIndustryType, setEditIndustryType] = useState("RETAIL");
  const [editCountry, setEditCountry] = useState("");
  const [editBaseCurrency, setEditBaseCurrency] = useState("");
  const [editKraPin, setEditKraPin] = useState("");
  const [editVatRegistered, setEditVatRegistered] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const [commissionInput, setCommissionInput] = useState("");
  const [savingOnlineStore, setSavingOnlineStore] = useState(false);
  const [onlineStoreError, setOnlineStoreError] = useState<string | null>(null);

  const [deactivateConfirm, setDeactivateConfirm] = useState("");
  const [togglingActive, setTogglingActive] = useState(false);

  const [resetTargetId, setResetTargetId] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [resetBusy, setResetBusy] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetSuccess, setResetSuccess] = useState<string | null>(null);

  useEffect(() => {
    const s = getSession();
    if (!s) {
      router.replace("/login");
      return;
    }
    setSessionState(s);
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router, params.id]);

  async function load() {
    try {
      const result = await apiGet<OrganizationDetail>(`/platform-admin/organizations/${params.id}`);
      setOrg(result);
      resetEditFields(result);
      setCommissionInput(
        result.onlineStore.commissionRate === null ? "" : String(Number((result.onlineStore.commissionRate * 100).toFixed(2))),
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load this organization.");
    }
  }

  function resetEditFields(o: OrganizationDetail) {
    setEditName(o.name);
    setEditIndustryType(o.industryType);
    setEditCountry(o.country);
    setEditBaseCurrency(o.baseCurrency);
    setEditKraPin(o.kraPin ?? "");
    setEditVatRegistered(o.vatRegistered);
  }

  async function saveEdit() {
    if (!org || !editName.trim()) return;
    setSavingEdit(true);
    setEditError(null);
    try {
      await apiPatch(`/platform-admin/organizations/${org.id}`, {
        name: editName.trim(),
        industryType: editIndustryType,
        country: editCountry.trim(),
        baseCurrency: editBaseCurrency.trim(),
        kraPin: editKraPin.trim() || undefined,
        vatRegistered: editVatRegistered,
      });
      setEditing(false);
      await load();
    } catch (err) {
      setEditError(err instanceof ApiError ? err.message : "Could not save changes.");
    } finally {
      setSavingEdit(false);
    }
  }

  // The soft-delete "delete tenant" action - blocks login for everyone in
  // the org while preserving all its data (see PlatformAdminService's own
  // comment on why this is never a real DELETE). Deactivating requires
  // typing the org's name first since it's disruptive; reactivating does
  // not, since it's the safe direction.
  async function toggleActive() {
    if (!org) return;
    const nextActive = !org.isActive;
    if (!nextActive && deactivateConfirm.trim() !== org.name) return;
    setTogglingActive(true);
    setError(null);
    try {
      await apiPatch(`/platform-admin/organizations/${org.id}/active`, { isActive: nextActive });
      setDeactivateConfirm("");
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not update tenant status.");
    } finally {
      setTogglingActive(false);
    }
  }

  function openReset(orgUserId: string) {
    setResetTargetId(orgUserId);
    setNewPassword("");
    setResetError(null);
    setResetSuccess(null);
  }

  async function submitReset() {
    if (!org || !resetTargetId || newPassword.length < 8) return;
    setResetBusy(true);
    setResetError(null);
    try {
      const result = await apiPatch<{ email: string; fullName: string }>(
        `/platform-admin/organizations/${org.id}/users/${resetTargetId}/reset-password`,
        { newPassword },
      );
      setResetSuccess(`Password reset for ${result.fullName} (${result.email}).`);
      setResetTargetId(null);
      setNewPassword("");
    } catch (err) {
      setResetError(err instanceof ApiError ? err.message : "Could not reset password.");
    } finally {
      setResetBusy(false);
    }
  }

  async function saveOnlineStore(addonActive: boolean) {
    if (!org) return;
    const trimmed = commissionInput.trim();
    const percent = Number(trimmed);
    if (trimmed && (!Number.isFinite(percent) || percent < 0 || percent > 50)) {
      setOnlineStoreError("The fee must be a percentage between 0 and 50.");
      return;
    }
    setSavingOnlineStore(true);
    setOnlineStoreError(null);
    try {
      await apiPatch(`/platform-admin/organizations/${org.id}/online-store`, {
        addonActive,
        commissionRate: trimmed ? Number((percent / 100).toFixed(4)) : null,
      });
      await load();
    } catch (err) {
      setOnlineStoreError(err instanceof ApiError ? err.message : "Could not update the Online Shop add-on.");
    } finally {
      setSavingOnlineStore(false);
    }
  }

  async function toggleSuspend() {
    if (!org?.subscription) return;
    setTogglingSuspend(true);
    try {
      await apiPatch(`/platform-admin/organizations/${org.id}/suspension`, {
        suspended: !org.subscription.manuallySuspended,
      });
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not update suspension.");
    } finally {
      setTogglingSuspend(false);
    }
  }

  if (!session) return null;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Nav session={session} />
      <main className="mx-auto max-w-3xl p-6">
        <button onClick={() => router.push("/organizations")} className="mb-4 text-amber-400 hover:underline">
          &larr; Tenants
        </button>
        {error && <p className="mb-4 rounded-md bg-red-950 p-3 text-sm text-red-300">{error}</p>}
        {!org && !error && <p className="text-secondary-500">Loading...</p>}
        {org && (
          <>
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-xl font-bold">{org.name}</h1>
                  {!org.isActive && <Badge variant="error">Deactivated</Badge>}
                </div>
                <p className="mt-1 text-sm text-secondary-500">
                  {org.industryType} · {org.country} · {org.baseCurrency} · created {new Date(org.createdAt).toLocaleString()}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {org.subscription && <Badge variant={STATUS_VARIANT[org.subscription.status]}>{org.subscription.status}</Badge>}
                <button
                  onClick={() => router.push(`/organizations/${org.id}/imports`)}
                  className="rounded-md bg-border px-3 py-1.5 text-sm hover:bg-primary-600"
                >
                  Bring in records
                </button>
                <button
                  onClick={() => setEditing((v) => !v)}
                  className="rounded-md bg-border px-3 py-1.5 text-sm hover:bg-primary-600"
                >
                  {editing ? "Cancel" : "Edit"}
                </button>
              </div>
            </div>

            {editing && (
              <section className="mt-4 rounded-lg border border-border p-4">
                <h2 className="font-semibold">Edit tenant</h2>
                <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
                  <div className="col-span-2">
                    <label className="mb-1 block text-xs text-secondary-500">Business name</label>
                    <input
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="w-full rounded-md border border-border bg-background p-2"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-secondary-500">Industry</label>
                    <select
                      value={editIndustryType}
                      onChange={(e) => setEditIndustryType(e.target.value)}
                      className="w-full rounded-md border border-border bg-background p-2"
                    >
                      {INDUSTRY_TYPES.map((t) => (
                        <option key={t} value={t}>{t}</option>
                      ))}
                      {!(INDUSTRY_TYPES as readonly string[]).includes(editIndustryType) && <option value={editIndustryType}>{editIndustryType}</option>}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-secondary-500">Country</label>
                    <input
                      value={editCountry}
                      onChange={(e) => setEditCountry(e.target.value)}
                      maxLength={2}
                      className="w-full rounded-md border border-border bg-background p-2"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-secondary-500">Currency</label>
                    <input
                      value={editBaseCurrency}
                      onChange={(e) => setEditBaseCurrency(e.target.value)}
                      maxLength={3}
                      className="w-full rounded-md border border-border bg-background p-2"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-secondary-500">KRA PIN</label>
                    <input
                      value={editKraPin}
                      onChange={(e) => setEditKraPin(e.target.value)}
                      className="w-full rounded-md border border-border bg-background p-2"
                    />
                  </div>
                  <div className="flex items-end pb-2">
                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={editVatRegistered}
                        onChange={(e) => setEditVatRegistered(e.target.checked)}
                        className="h-4 w-4"
                      />
                      VAT registered
                    </label>
                  </div>
                </div>
                {editError && <p className="mt-2 text-sm text-red-400">{editError}</p>}
                <button
                  onClick={() => void saveEdit()}
                  disabled={savingEdit || !editName.trim()}
                  className="mt-3 rounded-md bg-amber-500 px-4 py-2 text-sm font-semibold text-zinc-950 hover:bg-amber-400 disabled:opacity-40"
                >
                  {savingEdit ? "Saving..." : "Save changes"}
                </button>
              </section>
            )}

            <div className="mt-6 grid grid-cols-3 gap-3">
              <Stat label="Branches" value={String(org.branchCount)} />
              <Stat label="Staff" value={String(org.orgUserCount)} />
              <Stat label="Sales" value={String(org.saleCount)} />
            </div>

            {org.trial && (
              <div className="mt-6">
                <TrialEnd key={org.trial.endsAt ?? ""} organizationId={org.id} trial={org.trial} onChanged={load} />
              </div>
            )}

            <section className="mt-6 rounded-lg border border-border">
              <h2 className="border-b border-border bg-surface p-3 font-semibold">Subscription</h2>
              {!org.subscription ? (
                <p className="p-3 text-sm text-secondary-500">No subscription on record.</p>
              ) : (
                <div className="p-3 text-sm">
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <div><p className="text-xs text-secondary-500">Plan</p><p>{org.subscription.plan.name}</p></div>
                    <div>
                      <p className="text-xs text-secondary-500">Price a month</p>
                      <p>KES {org.subscription.monthlyPriceKes.toLocaleString()}</p>
                      {org.subscription.extraTills > 0 && (
                        <p className="text-xs text-secondary-500">
                          {org.subscription.plan.maxDevices} × KES {org.subscription.tillPriceKes.toLocaleString()} + {org.subscription.extraTills} extra × KES {org.subscription.extraTillPriceKes.toLocaleString()}
                        </p>
                      )}
                    </div>
                    <div><p className="text-xs text-secondary-500">Billed through</p><p>{new Date(org.subscription.currentPeriodEnd).toLocaleDateString()}</p></div>
                    <div><p className="text-xs text-secondary-500">Grace period</p><p>{org.subscription.graceDays} days</p></div>
                  </div>
                  <button
                    onClick={() => void toggleSuspend()}
                    disabled={togglingSuspend}
                    className={`mt-4 rounded-md px-3 py-1.5 text-sm font-semibold disabled:opacity-40 ${
                      org.subscription.manuallySuspended ? "bg-success-600 text-white hover:bg-success-700" : "bg-error-600 text-white hover:bg-error-700"
                    }`}
                  >
                    {togglingSuspend ? "..." : org.subscription.manuallySuspended ? "Reactivate tenant" : "Suspend tenant"}
                  </button>
                  <AgreedPrice
                    key={org.subscription.tillPriceKes}
                    organizationId={org.id}
                    plan={org.subscription.plan}
                    monthlyPriceKes={org.subscription.tillPriceKes}
                    onboardedByTeam={!!org.salesAgentId}
                    onChanged={load}
                  />
                  {org.subscription.plan.billingCycle === "SEASONAL" ? (
                    <SchoolExtras organizationId={org.id} plan={org.subscription.plan} extraTills={org.subscription.extraTills} extraBranches={org.subscription.extraBranches ?? 0} onChanged={load} />
                  ) : (
                    <ExtraTill organizationId={org.id} plan={org.subscription.plan} extraTills={org.subscription.extraTills} tillPriceKes={org.subscription.extraTillPriceKes} onChanged={load} />
                  )}
                  <BillingChoice organizationId={org.id} plan={org.subscription.plan} choice={org.subscription.billingChoice} bill={org.subscription.bill} hasAgreedPrice={org.subscription.agreedPriceKes != null} onChanged={load} />
                  <ChangePlan organizationId={org.id} currentTier={org.subscription.plan.tier} onChanged={load} />

                  {org.subscription.payments.length > 0 && (
                    <div className="mt-4 border-t border-border pt-3">
                      <p className="mb-2 text-xs uppercase tracking-wide text-secondary-500">Payment history</p>
                      <div className="space-y-1">
                        {org.subscription.payments.map((p) => (
                          <div key={p.id} className="flex justify-between text-xs text-secondary-500">
                            <span>{new Date(p.paidAt).toLocaleDateString()} · {p.method}{p.reference ? ` (${p.reference})` : ""}</span>
                            <span className="font-mono text-secondary-600">KES {Number(p.amount).toLocaleString()}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>

            <MarketingTeamCard organizationId={org.id} />

            <section className="mt-4 rounded-lg border border-border">
              <h2 className="border-b border-border bg-surface p-3 font-semibold">Online Shop add-on</h2>
              <div className="p-3 text-sm">
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <div>
                    <p className="text-xs text-secondary-500">Add-on</p>
                    {org.onlineStore.addonActive ? <Badge variant="success">On</Badge> : <Badge variant="neutral">Off</Badge>}
                  </div>
                  <div>
                    <p className="text-xs text-secondary-500">Shop</p>
                    <p>{org.onlineStore.isPublished ? "Live" : "Offline"}{org.onlineStore.slug ? ` · /s/${org.onlineStore.slug}` : ""}</p>
                  </div>
                  <div>
                    <p className="text-xs text-secondary-500">TUMA</p>
                    <p>{org.onlineStore.tumaConnected ? "Connected" : "Not connected"}</p>
                  </div>
                  <div>
                    <p className="text-xs text-secondary-500">Shopper fee on online orders (and commission on table orders and hotel bookings)</p>
                    <p>
                      {Number((org.onlineStore.effectiveCommissionRate * 100).toFixed(2))}%
                      {org.onlineStore.commissionRate === null && <span className="text-secondary-500"> (default)</span>}
                    </p>
                  </div>
                </div>
                <div className="mt-4 flex flex-wrap items-end gap-2">
                  <div>
                    <label className="block text-xs text-secondary-500">Custom shopper fee % (blank = default 3%, 0 = no fee)</label>
                    <input
                      value={commissionInput}
                      onChange={(e) => setCommissionInput(e.target.value)}
                      placeholder="3"
                      className="mt-1 w-28 rounded-md border border-border bg-surface p-2 text-sm"
                    />
                  </div>
                  <button
                    onClick={() => void saveOnlineStore(org.onlineStore.addonActive)}
                    disabled={savingOnlineStore}
                    className="rounded-md border border-border px-3 py-2 text-sm hover:bg-surface disabled:opacity-40"
                  >
                    Save rate
                  </button>
                  <button
                    onClick={() => void saveOnlineStore(!org.onlineStore.addonActive)}
                    disabled={savingOnlineStore}
                    className={`rounded-md px-3 py-2 text-sm font-semibold disabled:opacity-40 ${
                      org.onlineStore.addonActive ? "bg-error-600 text-white hover:bg-error-700" : "bg-success-600 text-white hover:bg-success-700"
                    }`}
                  >
                    {savingOnlineStore ? "..." : org.onlineStore.addonActive ? "Turn add-on off" : "Turn add-on on"}
                  </button>
                </div>
                {onlineStoreError && <p className="mt-2 text-sm text-red-400">{onlineStoreError}</p>}
                <p className="mt-2 text-xs text-secondary-500">
                  Turning the add-on off hides the shop immediately but keeps the business&apos;s settings.
                </p>
              </div>
            </section>

            <section className="mt-4 rounded-lg border border-border">
              <h2 className="border-b border-border bg-surface p-3 font-semibold">Branches</h2>
              {org.branches.length === 0 && <p className="p-3 text-sm text-secondary-500">None yet.</p>}
              {org.branches.map((b) => {
                const location = [b.subCounty, b.county].filter(Boolean).join(", ");
                return (
                  <div key={b.id} className="border-b border-border p-3 text-sm last:border-b-0">
                    {b.name} {location && <span className="text-secondary-500">({location})</span>}
                  </div>
                );
              })}
            </section>

            <section className="mt-4 rounded-lg border border-border">
              <h2 className="border-b border-border bg-surface p-3 font-semibold">Staff</h2>
              {resetSuccess && (
                <p className="border-b border-border bg-success-50 p-3 text-sm text-success-700">{resetSuccess}</p>
              )}
              {org.orgUsers.length === 0 && <p className="p-3 text-sm text-secondary-500">None yet.</p>}
              {org.orgUsers.map((u) => (
                <div key={u.id} className="border-b border-border p-3 text-sm last:border-b-0">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <span className={u.isActive ? "" : "text-secondary-500 line-through"}>
                        {u.user.fullName} ({u.user.email})
                      </span>{" "}
                      <span className="text-secondary-500">- {u.role}</span>
                      {!u.isActive && <span className="ml-2 text-xs text-red-400">deactivated</span>}
                    </div>
                    <button
                      onClick={() => (resetTargetId === u.id ? setResetTargetId(null) : openReset(u.id))}
                      className="shrink-0 text-xs font-medium text-amber-400 hover:underline"
                    >
                      {resetTargetId === u.id ? "Cancel" : "Reset password"}
                    </button>
                  </div>

                  {resetTargetId === u.id && (
                    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border pt-3">
                      <input
                        type="text"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="New password (min 8 characters)"
                        className="min-w-0 flex-1 rounded-md border border-border bg-background p-2 text-sm"
                      />
                      <button
                        onClick={() => void submitReset()}
                        disabled={resetBusy || newPassword.length < 8}
                        className="rounded-md bg-amber-500 px-3 py-2 text-xs font-semibold text-zinc-950 hover:bg-amber-400 disabled:opacity-40"
                      >
                        {resetBusy ? "..." : "Set new password"}
                      </button>
                      {resetError && <p className="w-full text-xs text-red-400">{resetError}</p>}
                    </div>
                  )}
                </div>
              ))}
            </section>

            <section className="mt-4 rounded-lg border border-red-900">
              <h2 className="border-b border-red-900 bg-red-950/40 p-3 font-semibold text-red-300">Danger zone</h2>
              <div className="p-3 text-sm">
                {org.isActive ? (
                  <>
                    <p className="text-secondary-500">
                      Deactivating blocks every login for this tenant - owner, managers, and cashiers alike -
                      immediately. Nothing is deleted; all sales, staff, and audit history stay intact and this
                      can be reversed at any time.
                    </p>
                    <label className="mb-1 mt-3 block text-xs text-secondary-500">
                      Type <span className="font-mono text-secondary-600">{org.name}</span> to confirm
                    </label>
                    <input
                      value={deactivateConfirm}
                      onChange={(e) => setDeactivateConfirm(e.target.value)}
                      className="w-full max-w-sm rounded-md border border-border bg-background p-2"
                    />
                    <div className="mt-3">
                      <button
                        onClick={() => void toggleActive()}
                        disabled={togglingActive || deactivateConfirm.trim() !== org.name}
                        className="rounded-md bg-red-700 px-4 py-2 text-sm font-semibold text-white hover:bg-red-600 disabled:opacity-40"
                      >
                        {togglingActive ? "..." : "Deactivate tenant"}
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <p className="text-secondary-500">
                      This tenant is deactivated
                      {org.deactivatedAt && ` since ${new Date(org.deactivatedAt).toLocaleString()}`}. No one can
                      log in until it&apos;s reactivated.
                    </p>
                    <button
                      onClick={() => void toggleActive()}
                      disabled={togglingActive}
                      className="mt-3 rounded-md bg-success-600 px-4 py-2 text-sm font-semibold text-white hover:bg-success-700 disabled:opacity-40"
                    >
                      {togglingActive ? "..." : "Reactivate tenant"}
                    </button>
                  </>
                )}
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border p-3">
      <p className="text-xs text-secondary-500">{label}</p>
      <p className="mt-1 font-mono text-lg">{value}</p>
    </div>
  );
}
