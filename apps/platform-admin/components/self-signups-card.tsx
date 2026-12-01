"use client";

import { useEffect, useState } from "react";
import { apiGet, apiPatch, apiPost, ApiError } from "../lib/api";
import { TeamPersonPicker } from "./team-person-picker";

interface SelfSignups {
  agent: { id: string; fullName: string; status: string; team: { id: string; name: string } } | null;
  unassignedBusinesses: number;
  given?: number;
}

/** Who businesses and schools that sign up on their own (no team member) are credited to. */
export function SelfSignupsCard() {
  const [data, setData] = useState<SelfSignups | null>(null);
  const [agentId, setAgentId] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const show = (d: SelfSignups) => {
    setData(d);
    setAgentId(d.agent?.id ?? "");
  };
  useEffect(() => {
    apiGet<SelfSignups>("/platform-admin/sales-teams/settings/self-signups")
      .then(show)
      .catch((err) => setError(err instanceof ApiError ? err.message : "Could not load."));
  }, []);

  async function run(work: () => Promise<SelfSignups>, done: (d: SelfSignups) => string) {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const d = await work();
      show(d);
      setMessage(done(d));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-lg border border-border bg-surface p-4 text-sm">
      <h2 className="font-semibold">Self sign-ups</h2>
      <p className="mt-1 text-secondary-500">
        Businesses (Shop, Build, Shamba, Rentals) and schools that sign up on their own, with no team member, are credited to this person, who earns on them like
        any business they signed up. Move any one of them later from the business page or the team page.
      </p>
      {data && (
        <p className="mt-2">
          Now going to: <strong>{data.agent ? `${data.agent.fullName} (${data.agent.team.name})` : "nobody"}</strong>
          {data.agent && data.agent.status !== "ACTIVE" && <span className="text-error-600"> - suspended, so nobody gets them until you choose someone else</span>}
        </p>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <TeamPersonPicker value={agentId} allowNone onChange={(p) => setAgentId(p?.agentId ?? "")} />
        <button
          type="button"
          disabled={busy || !data || agentId === (data.agent?.id ?? "")}
          onClick={() => void run(() => apiPatch<SelfSignups>("/platform-admin/sales-teams/settings/self-signups", { agentId: agentId || null }), () => "Saved.")}
          className="rounded-md bg-primary-600 px-3 py-1.5 font-semibold text-white hover:bg-primary-700 disabled:opacity-40"
        >
          Save
        </button>
      </div>
      {data && data.agent && data.unassignedBusinesses > 0 && (
        <div className="mt-3 border-t border-border pt-3">
          <p>
            {data.unassignedBusinesses} business{data.unassignedBusinesses === 1 ? "" : "es"} signed up before this and still {data.unassignedBusinesses === 1 ? "has" : "have"} no team member.
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              if (!window.confirm(`Give all ${data.unassignedBusinesses} to ${data.agent!.fullName}? They earn on each from its sign-up date, as if they had signed it up.`)) return;
              void run(() => apiPost<SelfSignups>("/platform-admin/sales-teams/settings/self-signups/give-unassigned", {}), (d) => `${d.given ?? 0} given to ${d.agent?.fullName}.`);
            }}
            className="mt-2 rounded-md border border-border px-3 py-1.5 font-semibold hover:bg-secondary-100 disabled:opacity-40"
          >
            Give them to {data.agent.fullName}
          </button>
        </div>
      )}
      {message && <p className="mt-2 text-success-600">{message}</p>}
      {error && <p className="mt-2 text-error-600">{error}</p>}
    </section>
  );
}
