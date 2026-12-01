"use client";

import { useState } from "react";
import { apiPatch, ApiError } from "../../../lib/api";

export interface Trial {
  app: "SHOP" | "BUILD" | "SHAMBA" | "NONE";
  onTrial: boolean;
  endsAt: string | null;
}

const APP_NAME: Record<Trial["app"], string> = { SHOP: "Till plan", BUILD: "ZARODA Build plan", SHAMBA: "ZARODA Shamba plan", NONE: "" };
/** A date as YYYY-MM-DD in Kenya time. */
const kenyaDay = (d: Date) => new Date(d.getTime() + 3 * 3600_000).toISOString().slice(0, 10);

/** Sets the last day of a business's trial, earlier or later, for shops, Build and Shamba. */
export function TrialEnd({ organizationId, trial, onChanged }: { organizationId: string; trial: Trial; onChanged: () => Promise<void> }) {
  const [endsOn, setEndsOn] = useState(trial.endsAt ? kenyaDay(new Date(trial.endsAt)) : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  if (trial.app === "NONE") return null;

  const today = kenyaDay(new Date());
  const max = kenyaDay(new Date(Date.now() + 365 * 86_400_000));
  const addDays = (n: number) => setEndsOn(kenyaDay(new Date(Math.max(Date.now(), new Date(`${endsOn || today}T12:00:00Z`).getTime()) + n * 86_400_000)));

  async function save() {
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      await apiPatch(`/platform-admin/organizations/${organizationId}/trial`, { endsOn });
      setSaved(true);
      await onChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not change the trial.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-lg border border-border bg-surface">
      <h2 className="border-b border-border bg-surface p-3 font-semibold">Trial</h2>
      <div className="p-3 text-sm">
        {!trial.endsAt ? (
          <p className="text-secondary-500">This business has no {APP_NAME[trial.app]} yet.</p>
        ) : !trial.onTrial ? (
          <p className="text-secondary-500">Not on a trial ({APP_NAME[trial.app]}): it has paid or is on a free plan.</p>
        ) : (
          <>
            <p>
              {APP_NAME[trial.app]} trial ends on <strong>{new Date(trial.endsAt).toLocaleDateString("en-KE", { dateStyle: "medium" })}</strong>.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <input type="date" value={endsOn} min={today} max={max} onChange={(e) => setEndsOn(e.target.value)} className="rounded-md border border-border bg-surface px-2 py-1.5" />
              {[7, 14, 30].map((n) => (
                <button key={n} type="button" onClick={() => addDays(n)} className="rounded-md border border-border px-2 py-1.5 text-xs hover:bg-secondary-100">
                  +{n} days
                </button>
              ))}
              <button type="button" onClick={() => setEndsOn(today)} className="rounded-md border border-border px-2 py-1.5 text-xs hover:bg-secondary-100">
                End today
              </button>
              <button
                type="button"
                onClick={() => void save()}
                disabled={busy || !endsOn}
                className="rounded-md bg-primary-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-primary-700 disabled:opacity-40"
              >
                {busy ? "..." : "Save trial end"}
              </button>
            </div>
            <p className="mt-1 text-xs text-secondary-500">The trial runs to the end of that day (Kenya time). Up to a year from today.</p>
            {saved && <p className="mt-1 text-xs text-success-600">Saved.</p>}
          </>
        )}
        {error && <p className="mt-1 text-xs text-error-600">{error}</p>}
      </div>
    </section>
  );
}
