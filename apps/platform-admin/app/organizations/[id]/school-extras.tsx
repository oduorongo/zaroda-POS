"use client";

import { useState } from "react";
import { apiPatch, ApiError } from "../../../lib/api";

type Plan = { name: string; maxExtraTills: number; maxExtraBranches?: number; extraTillAnnualKes?: string; extraBranchAnnualKes?: string };

/** A school supplier's extra tills and branches: each adds its yearly price to the unpaid term instalments. */
export function SchoolExtras({ organizationId, plan, extraTills, extraBranches, onChanged }: { organizationId: string; plan: Plan; extraTills: number; extraBranches: number; onChanged: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const maxBranches = plan.maxExtraBranches ?? 0;
  if (!plan.maxExtraTills && !maxBranches) return null;
  const tillKes = Number(plan.extraTillAnnualKes ?? 5000);
  const branchKes = Number(plan.extraBranchAnnualKes ?? 10000);

  async function set(path: "extra-tills" | "extra-branches", body: Record<string, number>) {
    setBusy(true);
    setError(null);
    try {
      await apiPatch(`/platform-admin/organizations/${organizationId}/${path}`, body);
      await onChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not change it.");
    } finally {
      setBusy(false);
    }
  }

  const row = (label: string, n: number, max: number, kes: number, path: "extra-tills" | "extra-branches", key: string, note: string) =>
    max > 0 && (
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="min-w-40">
          {label}: <b>{n}</b> <span className="text-secondary-500">(KES {kes.toLocaleString()} a year each{note})</span>
        </span>
        <button disabled={busy || n === 0} onClick={() => window.confirm(`Remove one ${label.toLowerCase().replace(/s$/, "")}?`) && void set(path, { [key]: n - 1 })} className="rounded-md border border-border px-3 py-1 disabled:opacity-40">
          −
        </button>
        <button disabled={busy || n >= max} onClick={() => void set(path, { [key]: n + 1 })} className="rounded-md bg-primary-600 px-3 py-1 font-semibold text-white disabled:opacity-40">
          + Add
        </button>
      </div>
    );

  return (
    <div className="mt-4 space-y-2 border-t border-border pt-3">
      <p className="text-xs uppercase tracking-wide text-secondary-500">Extra tills and branches</p>
      {row("Extra tills", extraTills, plan.maxExtraTills, tillKes, "extra-tills", "extraTills", "")}
      {row("Extra branches", extraBranches, maxBranches, branchKes, "extra-branches", "extraBranches", ", with its own till")}
      <p className="text-xs text-secondary-500">
        The unpaid term instalments are recalculated at once to include them (a term&apos;s share of the yearly price). Terms already paid are not changed.
        To remove one, the owner must first stop using that till or branch.
      </p>
      {error && <p className="text-xs text-error-600">{error}</p>}
    </div>
  );
}
