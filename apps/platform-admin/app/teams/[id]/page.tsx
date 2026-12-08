"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { apiGet, apiPatch, apiPost, ApiError } from "../../../lib/api";
import { getSession, type Session } from "../../../lib/auth";
import { Nav } from "../../../components/nav";
import { TeamPersonPicker } from "../../../components/team-person-picker";
import { TrainingAccounts, type TrainingAccount } from "../../../components/training-accounts";
import { Badge, Button, CredentialsCard, LoadingState } from "@zaroda/ui";

interface Agent {
  id: string;
  role: "LEADER" | "MEMBER";
  fullName: string;
  email: string;
  phone: string | null;
  status: "ACTIVE" | "SUSPENDED";
  mustChangePassword: boolean;
  lastLoginAt: string | null;
  payoutGateway: "MPESA_B2C" | "TUMA" | null;
  payoutAccount: string | null;
}

interface Team {
  id: string;
  name: string;
  region: string | null;
  status: "ACTIVE" | "PAUSED";
  memberShareRate: number;
  subscriptionShareRate: number;
  earningMonths: number;
  leaderOverrideRate: number;
  onboardingBonusKes: number;
  payoutCapRate: number;
  tenantCount: number;
  riderCount: number;
  agents: Agent[];
  businesses: Business[];
  schools: School[];
}

interface Business {
  id: string;
  name: string;
  industryType: string;
  signedUpAt: string;
  agentId: string | null;
}

interface School {
  id: string;
  name: string;
  signedUpAt: string;
  active: boolean;
  agentId: string;
}

const day = (d: string) => new Date(d).toLocaleDateString("en-KE");
const typeName = (t: string) => t.charAt(0) + t.slice(1).toLowerCase().replace(/_/g, " ");

/** The shops and schools one person brought in, folded away so a long list does not swamp the page. */
/** "Move": gives a business or school to another team member. The new person earns only on payments from now on. */
function MoveTo({ path, name, onMoved }: { path: string; name: string; onMoved: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [to, setTo] = useState<{ teamId: string; agentId: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className="text-xs font-semibold text-primary-600 hover:underline">
        Move
      </button>
    );
  return (
    <span className="flex w-full flex-wrap items-center gap-2">
      <TeamPersonPicker value={to?.agentId ?? ""} onChange={setTo} />
      <Button
        size="sm"
        disabled={!to || busy}
        onClick={async () => {
          if (!to || !window.confirm(`Move ${name}? The new person earns only on payments from now on; what was already earned stays.`)) return;
          setBusy(true);
          setError(null);
          try {
            await apiPatch(path, to);
            await onMoved();
            setOpen(false);
          } catch (err) {
            setError(err instanceof ApiError ? err.message : "Could not move it.");
          } finally {
            setBusy(false);
          }
        }}
      >
        Move
      </Button>
      <Button size="sm" variant="secondary" onClick={() => setOpen(false)}>
        Cancel
      </Button>
      {error && <span className="text-xs text-error-600">{error}</span>}
    </span>
  );
}

function BroughtIn({ businesses, schools, onMoved }: { businesses: Business[]; schools: School[]; onMoved: () => Promise<void> }) {
  if (!businesses.length && !schools.length) return <p className="mt-2 text-sm text-secondary-500">No shops or schools yet.</p>;
  return (
    <details className="mt-2 text-sm">
      <summary className="cursor-pointer font-medium">
        {businesses.length} shop{businesses.length === 1 ? "" : "s"} · {schools.length} school{schools.length === 1 ? "" : "s"}
      </summary>
      <ul className="mt-2 divide-y divide-border rounded-md border border-border">
        {businesses.map((b) => (
          <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
            <Link href={`/organizations/${b.id}`}>{b.name}</Link>
            <span className="flex items-center gap-3 text-secondary-500">
              {typeName(b.industryType)} · joined {day(b.signedUpAt)}
              <MoveTo path={`/platform-admin/sales-teams/shops/${b.id}`} name={b.name} onMoved={onMoved} />
            </span>
          </li>
        ))}
        {schools.map((s) => (
          <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
            <span>{s.name}</span>
            <span className="flex items-center gap-3 text-secondary-500">
              School{s.active ? "" : " (suspended)"} · joined {day(s.signedUpAt)}
              <MoveTo path={`/platform-admin/sales-teams/schools/${encodeURIComponent(s.id)}`} name={s.name} onMoved={onMoved} />
            </span>
          </li>
        ))}
      </ul>
    </details>
  );
}

type Sent = { email: boolean; sms: boolean };

function sentNote(sent?: Sent) {
  const ways = [sent?.email && "email", sent?.sms && "text message"].filter(Boolean).join(" and ");
  return ways ? `The sign-in link and password were sent to them by ${ways}.` : "Could not send it to them automatically - share it with them now.";
}

const teamLoginUrl = `${(process.env.NEXT_PUBLIC_TEAM_URL || process.env.NEXT_PUBLIC_BACKOFFICE_URL || "https://app.zarodashop.com").replace(/\/+$/, "")}/team/login`;
const toPct = (n: number) => String(Math.round(n * 10000) / 100);

/** One marketing team: its terms, its leader and members. Temporary passwords are shown once, here, to pass on. */
export default function TeamDetailPage() {
  const router = useRouter();
  const { id } = useParams<{ id: string }>();
  const [session, setSession] = useState<Session | null>(null);
  const [team, setTeam] = useState<Team | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [name, setName] = useState("");
  const [region, setRegion] = useState("");
  const [memberPct, setMemberPct] = useState("");
  const [leaderPct, setLeaderPct] = useState("");
  const [bonus, setBonus] = useState("");
  const [subPct, setSubPct] = useState("");
  const [months, setMonths] = useState("");
  const [capPct, setCapPct] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const [adding, setAdding] = useState<"LEADER" | "MEMBER" | null>(null);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [replace, setReplace] = useState(false);
  const [addBusy, setAddBusy] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  const [secret, setSecret] = useState<{ who: string; email: string; password: string; sent?: Sent } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [payoutFor, setPayoutFor] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ id: string; fullName: string; email: string; phone: string } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [payoutGateway, setPayoutGateway] = useState<"" | "MPESA_B2C" | "TUMA">("");
  const [payoutAccount, setPayoutAccount] = useState("");

  useEffect(() => {
    const s = getSession();
    if (!s) {
      router.replace("/login");
      return;
    }
    setSession(s);
  }, [router]);

  function apply(t: Team) {
    setTeam(t);
    setName(t.name);
    setRegion(t.region ?? "");
    setMemberPct(toPct(t.memberShareRate));
    setLeaderPct(toPct(t.leaderOverrideRate));
    setBonus(String(t.onboardingBonusKes));
    setSubPct(toPct(t.subscriptionShareRate));
    setMonths(String(t.earningMonths));
    setCapPct(toPct(t.payoutCapRate));
  }

  async function load() {
    setLoading(true);
    try {
      apply(await apiGet<Team>(`/platform-admin/sales-teams/${id}`));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load the team.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (session) void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session]);

  async function saveTerms(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      await apiPatch(`/platform-admin/sales-teams/${id}`, {
        name: name.trim(),
        region: region.trim(),
        memberShareRate: Number(memberPct || 0) / 100,
        leaderOverrideRate: Number(leaderPct || 0) / 100,
        onboardingBonusKes: Number(bonus || 0),
        subscriptionShareRate: Number(subPct || 0) / 100,
        earningMonths: Number(months || 12),
        payoutCapRate: Number(capPct || 0) / 100,
      });
      setSaved(true);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save.");
    } finally {
      setSaving(false);
    }
  }

  async function setTeamStatus(status: "ACTIVE" | "PAUSED") {
    setError(null);
    try {
      await apiPatch(`/platform-admin/sales-teams/${id}`, { status });
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not change the team's status.");
    }
  }

  async function addAgent(e: React.FormEvent) {
    e.preventDefault();
    if (!adding) return;
    setAddBusy(true);
    setAddError(null);
    try {
      const result = await apiPost<{ agent: Agent; temporaryPassword: string; sent?: Sent }>(
        `/platform-admin/sales-teams/${id}/${adding === "LEADER" ? "leader" : "members"}`,
        {
          fullName: fullName.trim(),
          email: email.trim(),
          ...(phone.trim() ? { phone: phone.trim() } : {}),
          ...(adding === "LEADER" && replace ? { replaceExistingLeader: true } : {}),
        },
      );
      setSecret({ who: result.agent.fullName, email: result.agent.email, password: result.temporaryPassword, sent: result.sent });
      setAdding(null);
      setFullName("");
      setEmail("");
      setPhone("");
      setReplace(false);
      await load();
    } catch (err) {
      setAddError(err instanceof ApiError ? err.message : "Could not add the person.");
    } finally {
      setAddBusy(false);
    }
  }

  async function setAgentStatus(agent: Agent, status: "ACTIVE" | "SUSPENDED") {
    setBusyId(agent.id);
    setError(null);
    try {
      await apiPatch(`/platform-admin/sales-agents/${agent.id}/status`, { status });
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not change their status.");
    } finally {
      setBusyId(null);
    }
  }

  async function savePayoutDetails(agent: Agent) {
    setBusyId(agent.id);
    setError(null);
    try {
      await apiPatch(`/platform-admin/sales-agents/${agent.id}/payout`, {
        payoutGateway: payoutGateway || null,
        ...(payoutAccount.trim() ? { payoutAccount: payoutAccount.trim() } : {}),
      });
      setPayoutFor(null);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save the payout details.");
    } finally {
      setBusyId(null);
    }
  }

  async function saveEdit() {
    if (!editing) return;
    setBusyId(editing.id);
    setError(null);
    setNotice(null);
    try {
      const result = await apiPatch<{ agent: Agent; emailChanged: boolean; temporaryPassword: string | null; sent?: Sent }>(`/platform-admin/sales-agents/${editing.id}`, {
        fullName: editing.fullName.trim(),
        email: editing.email.trim(),
        phone: editing.phone.trim(),
      });
      if (result.temporaryPassword) setSecret({ who: result.agent.fullName, email: result.agent.email, password: result.temporaryPassword, sent: result.sent });
      else setNotice(result.emailChanged ? `Saved. ${result.agent.fullName} now signs in with ${result.agent.email}; their password is unchanged.` : "Saved.");
      setEditing(null);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save the changes.");
    } finally {
      setBusyId(null);
    }
  }

  async function resetPassword(agent: Agent) {
    if (!confirm(`Give ${agent.fullName} a new temporary password? Their current password stops working.`)) return;
    setBusyId(agent.id);
    setError(null);
    try {
      const result = await apiPost<{ temporaryPassword: string; sent?: Sent }>(`/platform-admin/sales-agents/${agent.id}/reset-password`, {});
      setSecret({ who: agent.fullName, email: agent.email, password: result.temporaryPassword, sent: result.sent });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not reset the password.");
    } finally {
      setBusyId(null);
    }
  }

  if (!session) return null;

  const leader = team?.agents.find((a) => a.role === "LEADER" && a.status === "ACTIVE") ?? null;
  const members = team?.agents.filter((a) => a.role === "MEMBER") ?? [];
  const pastLeaders = team?.agents.filter((a) => a.role === "LEADER" && a.status !== "ACTIVE") ?? [];
  const orphans = team?.businesses.filter((b) => !team.agents.some((a) => a.id === b.agentId)) ?? [];

  const person = (a: Agent) => (
    <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface p-3">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold">{a.fullName}</span>
          <Badge variant={a.status === "ACTIVE" ? "success" : "error"}>{a.status === "ACTIVE" ? "Active" : "Suspended"}</Badge>
          {a.mustChangePassword && <Badge variant="warning">Has not set a password yet</Badge>}
        </div>
        <p className="text-sm text-secondary-500">
          {a.email}
          {a.phone ? ` · ${a.phone}` : ""} · {a.lastLoginAt ? `last signed in ${new Date(a.lastLoginAt).toLocaleDateString("en-KE")}` : "never signed in"}
        </p>
        <p className="text-sm text-secondary-500">
          Paid by: {a.payoutGateway === "MPESA_B2C" ? `M-Pesa to ${a.payoutAccount}` : a.payoutGateway === "TUMA" ? `TUMA to ${a.payoutAccount}` : "recorded by hand"}
        </p>
        {payoutFor === a.id && (
          <div className="mt-2 flex flex-wrap items-end gap-2">
            <label className="text-xs">
              How to pay
              <select className="mt-1 block rounded-md border border-border bg-background p-2 text-sm" value={payoutGateway} onChange={(e) => setPayoutGateway(e.target.value as "" | "MPESA_B2C" | "TUMA")}>
                <option value="">By hand</option>
                <option value="MPESA_B2C">M-Pesa (B2C)</option>
                <option value="TUMA">TUMA</option>
              </select>
            </label>
            <label className="text-xs">
              M-Pesa phone
              <input className="mt-1 block rounded-md border border-border bg-background p-2 text-sm" value={payoutAccount} onChange={(e) => setPayoutAccount(e.target.value)} placeholder="0712 345 678" />
            </label>
            <Button size="sm" disabled={busyId === a.id} onClick={() => void savePayoutDetails(a)}>
              Save
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setPayoutFor(null)}>
              Cancel
            </Button>
          </div>
        )}
        {editing?.id === a.id && (
          <div className="mt-2 space-y-2">
            <div className="flex flex-wrap items-end gap-2">
              <label className="text-xs">
                Full name
                <input className="mt-1 block rounded-md border border-border bg-background p-2 text-sm" value={editing.fullName} onChange={(e) => setEditing({ ...editing, fullName: e.target.value })} />
              </label>
              <label className="text-xs">
                Email (their sign-in)
                <input type="email" className="mt-1 block rounded-md border border-border bg-background p-2 text-sm" value={editing.email} onChange={(e) => setEditing({ ...editing, email: e.target.value })} />
              </label>
              <label className="text-xs">
                Phone
                <input className="mt-1 block rounded-md border border-border bg-background p-2 text-sm" value={editing.phone} onChange={(e) => setEditing({ ...editing, phone: e.target.value })} placeholder="0712 345 678" />
              </label>
              <Button size="sm" disabled={busyId === a.id || editing.fullName.trim().length < 2 || !editing.email.trim()} onClick={() => void saveEdit()}>
                Save
              </Button>
              <Button size="sm" variant="secondary" onClick={() => setEditing(null)}>
                Cancel
              </Button>
            </div>
            {a.mustChangePassword && editing.email.trim().toLowerCase() !== a.email && (
              <p className="text-xs text-secondary-600">They have not signed in yet, so a new temporary password goes to the new email when you save.</p>
            )}
          </div>
        )}
        <BroughtIn businesses={team?.businesses.filter((b) => b.agentId === a.id) ?? []} schools={team?.schools.filter((x) => x.agentId === a.id) ?? []} onMoved={load} />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" size="sm" onClick={() => setEditing(editing?.id === a.id ? null : { id: a.id, fullName: a.fullName, email: a.email, phone: a.phone ?? "" })}>
          Edit
        </Button>
        <Button variant="secondary" size="sm" onClick={() => { setPayoutFor(a.id); setPayoutGateway(a.payoutGateway ?? ""); setPayoutAccount(a.payoutAccount ?? ""); }}>
          Payout details
        </Button>
        <Button variant="secondary" size="sm" disabled={busyId === a.id} onClick={() => void resetPassword(a)}>
          New password
        </Button>
        {a.status === "ACTIVE" ? (
          <Button variant="secondary" size="sm" disabled={busyId === a.id} onClick={() => void setAgentStatus(a, "SUSPENDED")}>
            Suspend
          </Button>
        ) : (
          <Button size="sm" disabled={busyId === a.id} onClick={() => void setAgentStatus(a, "ACTIVE")}>
            Reactivate
          </Button>
        )}
      </div>
    </li>
  );

  const addForm = adding && (
    <form onSubmit={addAgent} className="space-y-3 rounded-lg border border-border bg-surface p-4">
      <h2 className="font-semibold">{adding === "LEADER" ? (leader ? "Replace the team leader" : "Add the team leader") : "Add a member"}</h2>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="text-sm">
          Full name
          <input required autoFocus className="mt-1 w-full rounded-md border border-border bg-background p-2" value={fullName} onChange={(e) => setFullName(e.target.value)} />
        </label>
        <label className="text-sm">
          Email (their sign-in)
          <input required type="email" className="mt-1 w-full rounded-md border border-border bg-background p-2" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="text-sm">
          Phone (optional)
          <input className="mt-1 w-full rounded-md border border-border bg-background p-2" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0712 345 678" />
        </label>
      </div>
      {adding === "LEADER" && leader && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} />
          Suspend {leader.fullName} and make this person the leader
        </label>
      )}
      {adding === "LEADER" && leader && !replace && <p className="text-sm text-secondary-600">This team already has a leader. Tick the box above to replace them, then Create account.</p>}
      {addError && <p className="text-sm text-error-600">{addError}</p>}
      <Button type="submit" disabled={addBusy || !fullName.trim() || !email.trim() || (adding === "LEADER" && !!leader && !replace)}>
        {addBusy ? "Creating..." : "Create account"}
      </Button>
      <p className="text-xs text-secondary-500">A temporary password is created and shown once for you to pass on.</p>
    </form>
  );

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Nav session={session} />
      <main className="mx-auto max-w-4xl space-y-6 p-6">
        <Link href="/teams" className="text-sm text-secondary-500 hover:text-foreground">
          &larr; All teams
        </Link>
        {loading && <LoadingState label="Loading team..." />}
        {error && <p className="text-sm text-error-600">{error}</p>}
        {notice && <p className="text-sm text-success-700">{notice}</p>}

        {secret && (
          <CredentialsCard
            title={`Sign-in details for ${secret.who}`}
            shareHeading={`ZARODA Team sign-in for ${secret.who}`}
            loginUrl={teamLoginUrl}
            email={secret.email}
            password={secret.password}
            onDone={() => setSecret(null)}
          >
            <p className="mt-3 font-medium">{sentNote(secret.sent)}</p>
            <p className="mt-1 text-secondary-600">It is shown here once and cannot be looked up later. They must choose their own password straight away.</p>
          </CredentialsCard>
        )}

        {team && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-xl font-bold">{team.name}</h1>
                <p className="text-sm text-secondary-500">
                  {team.tenantCount} shop{team.tenantCount === 1 ? "" : "s"} · {team.schools.length} school{team.schools.length === 1 ? "" : "s"} · {team.riderCount} rider{team.riderCount === 1 ? "" : "s"} brought in
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant={team.status === "ACTIVE" ? "success" : "warning"}>{team.status === "ACTIVE" ? "Active" : "Paused"}</Badge>
                {team.status === "ACTIVE" ? (
                  <Button variant="secondary" size="sm" onClick={() => void setTeamStatus("PAUSED")}>
                    Pause team
                  </Button>
                ) : (
                  <Button size="sm" onClick={() => void setTeamStatus("ACTIVE")}>
                    Resume team
                  </Button>
                )}
              </div>
            </div>
            {team.status === "PAUSED" && <p className="text-sm text-secondary-500">While paused, nobody on this team can sign in.</p>}

            <form onSubmit={saveTerms} className="space-y-3 rounded-lg border border-border bg-surface p-4">
              <h2 className="font-semibold">Name and earning terms</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-sm">
                  Team name
                  <input required className="mt-1 w-full rounded-md border border-border bg-background p-2" value={name} onChange={(e) => setName(e.target.value)} />
                </label>
                <label className="text-sm">
                  Region
                  <input className="mt-1 w-full rounded-md border border-border bg-background p-2" value={region} onChange={(e) => setRegion(e.target.value)} />
                </label>
                <label className="text-sm">
                  Member share (% of Zaroda&apos;s online-order commission)
                  <input type="number" min={0} max={100} step="0.01" className="mt-1 w-full rounded-md border border-border bg-background p-2" value={memberPct} onChange={(e) => setMemberPct(e.target.value)} />
                </label>
                <label className="text-sm">
                  Subscription share (% of each monthly subscription the shop pays)
                  <input type="number" min={0} max={100} step="0.01" className="mt-1 w-full rounded-md border border-border bg-background p-2" value={subPct} onChange={(e) => setSubPct(e.target.value)} />
                </label>
                <label className="text-sm">
                  Earning months (how long after sign-up the shop keeps earning)
                  <input type="number" min={1} max={120} step="1" className="mt-1 w-full rounded-md border border-border bg-background p-2" value={months} onChange={(e) => setMonths(e.target.value)} />
                </label>
                <label className="text-sm">
                  Leader override (% of commission + subscriptions from all the team&apos;s shops, paid on top)
                  <input type="number" min={0} max={100} step="0.01" className="mt-1 w-full rounded-md border border-border bg-background p-2" value={leaderPct} onChange={(e) => setLeaderPct(e.target.value)} />
                </label>
                <label className="text-sm">
                  Bonus per business (KES, on its first yearly payment, or its second monthly one)
                  <input type="number" min={0} step="1" className="mt-1 w-full rounded-md border border-border bg-background p-2" value={bonus} onChange={(e) => setBonus(e.target.value)} />
                </label>
                <label className="text-sm">
                  Payout cap (max % of Zaroda&apos;s revenue from one shop in a month that member + leader earn together)
                  <input type="number" min={0} max={100} step="0.01" className="mt-1 w-full rounded-md border border-border bg-background p-2" value={capPct} onChange={(e) => setCapPct(e.target.value)} />
                </label>
              </div>
              <p className="text-xs text-secondary-500">A change only affects what is earned after it, never what was already earned.</p>
              <div className="flex items-center gap-3">
                <Button type="submit" disabled={saving}>
                  {saving ? "Saving..." : "Save"}
                </Button>
                {saved && <span className="text-sm text-success-600">Saved.</span>}
              </div>
            </form>

            <section className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-semibold">Team leader</h2>
                <Button size="sm" variant="secondary" onClick={() => { setAdding(adding === "LEADER" ? null : "LEADER"); setAddError(null); }}>
                  {leader ? "Replace leader" : "Add leader"}
                </Button>
              </div>
              {leader ? <ul>{person(leader)}</ul> : <p className="text-sm text-secondary-500">This team has no leader yet.</p>}
              {adding === "LEADER" && addForm}
              {pastLeaders.length > 0 && (
                <details className="text-sm text-secondary-500">
                  <summary className="cursor-pointer">Earlier leaders ({pastLeaders.length})</summary>
                  <ul className="mt-2 space-y-2">{pastLeaders.map(person)}</ul>
                </details>
              )}
            </section>

            <section className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-semibold">Members ({members.length})</h2>
                <Button size="sm" variant="secondary" onClick={() => { setAdding(adding === "MEMBER" ? null : "MEMBER"); setAddError(null); }}>
                  Add member
                </Button>
              </div>
              {members.length === 0 && <p className="text-sm text-secondary-500">No members yet. The leader will be able to add members once they sign in.</p>}
              {adding === "MEMBER" && addForm}
              <ul className="space-y-2">{members.map(person)}</ul>
            </section>

            {orphans.length > 0 && (
              <section className="space-y-2">
                <h2 className="font-semibold">Shops with no member</h2>
                <p className="text-sm text-secondary-500">The team brought these in, but no member is recorded as signing them up.</p>
                <BroughtIn businesses={orphans} schools={[]} onMoved={load} />
              </section>
            )}

            <TrainingAccounts
              handoverKey={`training-passwords:${id}`}
              load={() => apiGet<TrainingAccount[]>(`/platform-admin/sales-teams/${id}/training-accounts`)}
              create={() => apiPost<{ accounts: TrainingAccount[]; failed: string[] }>(`/platform-admin/sales-teams/${id}/training-accounts`, {})}
              reset={(type) => apiPost<{ password: string }>(`/platform-admin/sales-teams/${id}/training-accounts/${type}/reset-password`, {})}
              setOnlineShop={(organizationId, on) => apiPatch(`/platform-admin/organizations/${organizationId}/online-store`, { addonActive: on })}
            />

          </>
        )}
      </main>
    </div>
  );
}
