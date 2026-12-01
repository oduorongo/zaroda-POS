"use client";

import { FloatingThemeToggle, PasswordInput } from "@zaroda/ui";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ApiError } from "../../lib/api";
import { setSession, decodeRole } from "../../lib/auth";

interface RegisterResponse {
  accessToken: string;
  organizationId: string;
  orgUserId: string;
  branchId: string;
  terminalId: string;
}

const INDUSTRY_TYPES = [
  { value: "RETAIL", label: "Retail" },
  { value: "RESTAURANT", label: "Restaurant" },
  { value: "SALON", label: "Salon" },
  { value: "RENTAL", label: "Property rentals (landlord)" },
  { value: "SCHOOL_SUPPLIER", label: "School supplier (sells to schools on credit)" },
  { value: "UNIFORM_MAKER", label: "School uniforms (makes uniforms with tailors, sells to schools)" },
  { value: "HOTEL", label: "Hotel / lodge (rooms, front desk)" },
  { value: "MANUFACTURING", label: "Production (makes what it sells: bakery, juice, soap, tree nursery)" },
  { value: "SERVICE", label: "Service business (garage, repairs, transport)" },
];

/**
 * The tenant-onboarding entry point - POST /auth/register creates a
 * brand new Organization + OWNER User + first Branch + first Terminal in
 * one call. No API-base-URL field like /login has: registering only
 * makes sense against a real deployment, not something worth pointing at
 * an arbitrary URL the way logging into an already-known org is.
 */
const apiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:3001";

export default function RegisterPage() {
  const router = useRouter();
  const [organizationName, setOrganizationName] = useState("");
  const [industryType, setIndustryType] = useState("RETAIL");
  const [branchName, setBranchName] = useState("Main");
  const [terminalLabel, setTerminalLabel] = useState("Register 1");
  const [ownerFullName, setOwnerFullName] = useState("");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [ownerPassword, setOwnerPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<RegisterResponse | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`${apiBaseUrl.replace(/\/+$/, "")}/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationName: organizationName.trim(),
          industryType,
          branchName: branchName.trim(),
          terminalLabel: terminalLabel.trim() || undefined,
          ownerFullName: ownerFullName.trim(),
          ownerEmail: ownerEmail.trim(),
          ownerPassword,
        }),
      });
      const json = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new ApiError(typeof json.message === "string" ? json.message : "Registration failed", response.status);
      }
      const data = json as RegisterResponse;
      setResult(data);
      const role = decodeRole(data.accessToken) ?? "OWNER";
      setSession({ apiBaseUrl, accessToken: data.accessToken, role, email: ownerEmail.trim(), industryType });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Registration failed - check the API URL and try again");
    } finally {
      setBusy(false);
    }
  }

  if (result) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4 text-foreground">
        <div className="w-full max-w-lg space-y-4 rounded-xl bg-surface p-6 shadow-xl">
          <h1 className="text-2xl font-bold text-green-400">Organization created</h1>
          <p className="text-sm text-secondary-500">
            Save these IDs - the terminal PWA&apos;s setup screen and any additional back-office device will need
            them. You&apos;re already signed in here.
          </p>
          <dl className="space-y-2 rounded-md bg-background p-4 text-sm">
            <Row label="Organization ID" value={result.organizationId} />
            <Row label="Branch ID" value={result.branchId} />
            <Row label="Terminal ID" value={result.terminalId} />
          </dl>
          <button
            onClick={() => router.push("/dashboard")}
            className="w-full rounded-md bg-primary-600 p-3 font-semibold hover:bg-primary-500"
          >
            Continue to Back Office
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4 text-foreground">
      <FloatingThemeToggle />
      <form onSubmit={handleSubmit} className="w-full max-w-md space-y-4 rounded-xl bg-surface p-6 shadow-xl">
        <h1 className="text-2xl font-bold">Set up a new organization</h1>
        <p className="text-sm text-secondary-500">
          Creates your organization, its first branch and terminal, and your owner account in one step.
        </p>
        <div>
          <label className="block text-sm font-medium text-secondary-600">Business name</label>
          <input
            className="mt-1 w-full rounded-md border border-secondary-500 bg-background p-2.5"
            value={organizationName}
            onChange={(e) => setOrganizationName(e.target.value)}
            required
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-secondary-600">Industry</label>
          <select
            className="mt-1 w-full rounded-md border border-secondary-500 bg-background p-2.5"
            value={industryType}
            onChange={(e) => setIndustryType(e.target.value)}
          >
            {INDUSTRY_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-medium text-secondary-600">First branch name</label>
            <input
              className="mt-1 w-full rounded-md border border-secondary-500 bg-background p-2.5"
              value={branchName}
              onChange={(e) => setBranchName(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-secondary-600">First terminal name</label>
            <input
              className="mt-1 w-full rounded-md border border-secondary-500 bg-background p-2.5"
              value={terminalLabel}
              onChange={(e) => setTerminalLabel(e.target.value)}
            />
          </div>
        </div>
        <hr className="border-border" />
        <div>
          <label className="block text-sm font-medium text-secondary-600">Your name</label>
          <input
            className="mt-1 w-full rounded-md border border-secondary-500 bg-background p-2.5"
            value={ownerFullName}
            onChange={(e) => setOwnerFullName(e.target.value)}
            required
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-secondary-600">Your email</label>
          <input
            type="email"
            className="mt-1 w-full rounded-md border border-secondary-500 bg-background p-2.5"
            value={ownerEmail}
            onChange={(e) => setOwnerEmail(e.target.value)}
            required
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-secondary-600">Password (min 8 characters)</label>
          <PasswordInput
            
            className="mt-1 w-full rounded-md border border-secondary-500 bg-background p-2.5"
            value={ownerPassword}
            onChange={(e) => setOwnerPassword(e.target.value)}
            minLength={8}
            required
          />
        </div>
        {error && <p className="rounded-md bg-red-950 p-2.5 text-sm text-red-300">{error}</p>}
        <button
          type="submit"
          disabled={busy}
          className="w-full rounded-md bg-primary-600 p-3 text-lg font-semibold hover:bg-primary-500 disabled:opacity-50"
        >
          {busy ? "Creating..." : "Create organization"}
        </button>
        <button
          type="button"
          onClick={() => router.push("/login")}
          className="w-full text-center text-sm text-primary-400 hover:underline"
        >
          Already have an organization? Log in
        </button>
      </form>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <dt className="text-secondary-500">{label}</dt>
      <dd className="font-mono text-xs">{value}</dd>
    </div>
  );
}
