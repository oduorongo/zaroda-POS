"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { db, forgetOldBusiness, unsentSales, type OutboxSale } from "../../lib/db";
import { apiPost, apiGet, ApiError } from "../../lib/api";
import { ThemeToggle, PasswordInput } from "@zaroda/ui";

interface LoginResponse {
  accessToken: string;
}

interface OrgUserResponse {
  id: string;
  role: string;
  user: { fullName: string };
}

interface TaxClassResponse {
  rate: string;
  isExempt: boolean;
}

interface VariantResponse {
  id: string;
  productId: string;
  sku: string;
  name?: string | null;
  barcode: string | null;
  price: string;
  quantityMode: "COUNT" | "WEIGHT";
}

interface ProductResponse {
  id: string;
  name: string;
  isService?: boolean;
  taxClass: TaxClassResponse | null;
  variants: VariantResponse[];
}

interface OrganizationResponse {
  industryType: string;
}

interface BranchResponse {
  id: string;
  name: string;
}

interface TerminalResponse {
  id: string;
  branchId: string;
  deviceLabel: string;
}

/**
 * First-run device provisioning, in two steps now that GET /branches and
 * GET /terminals exist: a manager logs in first (step 1), then picks the
 * branch/terminal from real dropdowns fed by those endpoints (step 2) -
 * previously this asked for both raw UUIDs upfront, pasted in from the
 * API/seed output directly, since neither endpoint existed yet. That
 * one-time manager login still means the terminal never needs those
 * credentials again after this screen - it switches to PIN-based cashier
 * login from here on (DESIGN.md §9).
 */
const apiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:3001";

export default function SetupPage() {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2>(1);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [accessToken, setAccessToken] = useState("");
  const [branches, setBranches] = useState<BranchResponse[]>([]);
  const [terminals, setTerminals] = useState<TerminalResponse[]>([]);
  const [branchId, setBranchId] = useState("");
  const [terminalId, setTerminalId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [businesses, setBusinesses] = useState<{ id: string; name: string }[] | null>(null);

  function handleLogin(event: React.FormEvent) {
    event.preventDefault();
    void signIn();
  }

  async function signIn(organizationId?: string) {
    setError(null);
    setBusy(true);
    try {
      const { accessToken: token } = await apiPost<LoginResponse>("/auth/login", { email, password, ...(organizationId ? { organizationId } : {}) }, undefined, apiBaseUrl);
      setBusinesses(null);
      const [branchList, terminalList] = await Promise.all([
        apiGet<BranchResponse[]>("/branches", token, apiBaseUrl),
        apiGet<TerminalResponse[]>("/terminals", token, apiBaseUrl),
      ]);
      if (branchList.length === 0) {
        setError("This organization has no branches yet - create one in the back office first.");
        return;
      }
      setAccessToken(token);
      setBranches(branchList);
      setTerminals(terminalList);
      setBranchId(branchList[0].id);
      setStep(2);
    } catch (err) {
      // an account in more than one business picks which one this till is for
      const choices = err instanceof ApiError && err.status === 409 ? (err.body as { organizations?: { id: string; name: string }[] } | undefined)?.organizations : undefined;
      if (choices?.length) {
        setBusinesses(choices);
        return;
      }
      setError(err instanceof ApiError ? err.message : "Login failed - check the API URL and try again");
    } finally {
      setBusy(false);
    }
  }

  const terminalsForBranch = terminals.filter((t) => t.branchId === branchId);
  // sales the till made for the business it was set up for before, that never reached it
  const [stuck, setStuck] = useState<{ sales: OutboxSale[]; branchName: string } | null>(null);

  async function removeStuck() {
    if (!stuck) return;
    const total = stuck.sales.reduce((s, x) => s + x.paymentAmount, 0);
    if (!window.confirm(`Remove ${stuck.sales.length} unsent sale${stuck.sales.length === 1 ? "" : "s"} (KES ${total.toFixed(2)}) from this till? ${stuck.sales.length === 1 ? "It" : "They"} never reached the old business's books, and cannot be brought back.`)) return;
    await db.outbox.bulkDelete(stuck.sales.map((x) => x.clientId));
    setStuck(null);
  }

  async function handleFinish(event: React.FormEvent) {
    event.preventDefault();
    if (!terminalId) return;
    setError(null);
    setBusy(true);
    try {
      const org = await apiGet<OrganizationResponse>("/organizations/me", accessToken, apiBaseUrl);
      const previous = await db.deviceConfig.get("device");
      if (previous && previous.terminalId !== terminalId) {
        if ((await unsentSales()) > 0) {
          const sales = await db.outbox.where("status").anyOf(["pending", "syncing", "failed"]).sortBy("createdAt");
          setStuck({ sales, branchName: previous.branchName });
          return;
        }
        await forgetOldBusiness();
      }

      await db.deviceConfig.put({
        id: "device",
        apiBaseUrl,
        branchId,
        terminalId,
        branchName: branches.find((b) => b.id === branchId)?.name ?? "",
        terminalLabel: terminals.find((t) => t.id === terminalId)?.deviceLabel ?? "",
        orgUsersCachedAt: null,
        catalogCachedAt: null,
        industryType: org.industryType,
      });

      const orgUsers = await apiGet<OrgUserResponse[]>("/org-users", accessToken, apiBaseUrl);
      await db.orgUsers.clear();
      await db.orgUsers.bulkPut(orgUsers.map((ou) => ({ id: ou.id, role: ou.role, fullName: ou.user.fullName })));

      const products = await apiGet<ProductResponse[]>("/products", accessToken, apiBaseUrl);
      const variants = products.flatMap((product) =>
        product.variants.map((variant) => ({
          id: variant.id,
          productId: product.id,
          // The option name ("Large loaf 800g") goes with the product name, so the till tile, search, cart and receipt all show it.
          productName: variant.name?.trim() ? (variant.name.trim().toLowerCase().startsWith(product.name.toLowerCase()) ? variant.name.trim() : `${product.name} - ${variant.name.trim()}`) : product.name,
          sku: variant.sku,
          barcode: variant.barcode,
          price: Number(variant.price),
          taxRate: product.taxClass && !product.taxClass.isExempt ? Number(product.taxClass.rate) : 0,
          quantityMode: variant.quantityMode,
          isService: !!product.isService,
        })),
      );
      await db.variants.clear();
      await db.variants.bulkPut(variants);

      const now = new Date().toISOString();
      await db.deviceConfig.update("device", { orgUsersCachedAt: now, catalogCachedAt: now });

      router.replace("/login");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Setup failed - try again");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4 text-foreground">
      <div className="w-full max-w-md rounded-xl bg-surface p-6 shadow-xl">
        <div className="flex justify-end">
          <ThemeToggle />
        </div>
        <div className="flex flex-col items-center text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon-192.png" alt="Zaroda" className="h-12 w-12 rounded-xl" />
          <span className="mt-2 text-sm font-bold tracking-tight">
            Zaroda <span className="text-[#d4af37]">POS</span>
          </span>
        </div>

        <h1 className="mt-4 text-2xl font-bold">Set up this till</h1>
        <p className="mt-1 text-sm text-secondary-500">
          Owner or manager: sign in once on this device to turn it into a till. After this, your cashiers just tap
          their PIN to start selling.
        </p>

        {step === 1 && businesses && (
          <div className="mt-6 space-y-3">
            <p className="text-sm font-medium text-secondary-600">This account works in more than one business. Which one is this till for?</p>
            {businesses.map((b) => (
              <button
                key={b.id}
                type="button"
                disabled={busy}
                onClick={() => void signIn(b.id)}
                className="w-full rounded-md border border-secondary-500 bg-background p-3 text-left font-semibold hover:border-primary-500 disabled:opacity-50"
              >
                {b.name}
              </button>
            ))}
            {error && <p className="rounded-md bg-red-950 p-2.5 text-sm text-red-300">{error}</p>}
            <button type="button" onClick={() => setBusinesses(null)} className="w-full text-center text-sm text-secondary-500 hover:underline">
              ← Use a different email
            </button>
          </div>
        )}

        {step === 1 && !businesses && (
          <form onSubmit={handleLogin} className="mt-6 space-y-4">
            <div>
              <label className="block text-sm font-medium text-secondary-600">Owner / manager email</label>
              <input
                type="email"
                className="mt-1 w-full rounded-md border border-secondary-500 bg-background p-2.5"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-secondary-600">Password</label>
              <PasswordInput
                
                className="mt-1 w-full rounded-md border border-secondary-500 bg-background p-2.5"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>

            {error && <p className="rounded-md bg-red-950 p-2.5 text-sm text-red-300">{error}</p>}

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-md bg-primary-600 p-3 text-lg font-semibold text-white hover:bg-primary-500 disabled:opacity-50"
            >
              {busy ? "Signing in..." : "Set up this till"}
            </button>
          </form>
        )}

        {step === 2 && (
          <form onSubmit={handleFinish} className="mt-6 space-y-4">
            <div>
              <label className="block text-sm font-medium text-secondary-600">Branch</label>
              <select
                className="mt-1 w-full rounded-md border border-secondary-500 bg-background p-2.5"
                value={branchId}
                onChange={(e) => {
                  setBranchId(e.target.value);
                  setTerminalId("");
                }}
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-secondary-600">Terminal</label>
              <select
                className="mt-1 w-full rounded-md border border-secondary-500 bg-background p-2.5"
                value={terminalId}
                onChange={(e) => setTerminalId(e.target.value)}
                required
              >
                <option value="">Select a terminal...</option>
                {terminalsForBranch.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.deviceLabel}
                  </option>
                ))}
              </select>
              {terminalsForBranch.length === 0 && (
                <p className="mt-1 text-xs text-amber-400">
                  No terminals at this branch yet - add one in the back office first.
                </p>
              )}
            </div>

            {error && <p className="rounded-md bg-red-950 p-2.5 text-sm text-red-300">{error}</p>}

            {stuck && (
              <div className="space-y-3 rounded-md border border-amber-500/50 bg-amber-500/10 p-3 text-sm">
                <p className="font-semibold">This till has {stuck.sales.length === 1 ? "a sale" : `${stuck.sales.length} sales`} it never sent</p>
                <p className="text-secondary-600">
                  {stuck.sales.length === 1 ? "It was" : "They were"} made when this till was set up for {stuck.branchName ? `the branch "${stuck.branchName}"` : "another business"}, and
                  {stuck.sales.length === 1 ? " is" : " are"} still only on this device. Setting the till up again now would lose {stuck.sales.length === 1 ? "it" : "them"}, so it is stopped.
                </p>
                <ul className="space-y-1">
                  {stuck.sales.map((x) => (
                    <li key={x.clientId} className="rounded bg-surface p-2">
                      <span className="font-semibold">KES {x.paymentAmount.toFixed(2)}</span> · {new Date(x.createdAt).toLocaleString()}
                      {x.lastError && <span className="block text-xs text-red-500">Not accepted: {x.lastError}</span>}
                    </li>
                  ))}
                </ul>
                <p className="text-secondary-600">Choose one:</p>
                <button type="button" onClick={() => router.push("/pos")} className="w-full rounded-md bg-primary-600 p-3 font-semibold text-white hover:bg-primary-500">
                  Go back to the old till and send {stuck.sales.length === 1 ? "it" : "them"}
                </button>
                <p className="text-xs text-secondary-500">A cashier signs in with their PIN while online; the till sends it by itself. Then come back here.</p>
                <button type="button" onClick={() => void removeStuck()} className="w-full rounded-md border border-red-500 p-3 font-semibold text-red-500 hover:bg-red-500/10">
                  Remove {stuck.sales.length === 1 ? "it" : "them"} from this till
                </button>
                <p className="text-xs text-secondary-500">Only if {stuck.sales.length === 1 ? "this sale was" : "these sales were"} a test, or already recorded another way.</p>
              </div>
            )}

            <div className="flex gap-3">
              <button type="button" onClick={() => setStep(1)} className="flex-1 rounded-md bg-border p-3">
                Back
              </button>
              <button
                type="submit"
                disabled={busy || !terminalId}
                className="flex-1 rounded-md bg-primary-600 p-3 text-lg font-semibold text-white hover:bg-primary-500 disabled:opacity-50"
              >
                {busy ? "Setting up..." : "Finish setup"}
              </button>
            </div>
          </form>
        )}
        <p className="mt-6 text-center text-xs text-secondary-500">
          Powered by Zaroda Solutions. Innovative. Reliable. Forward.
        </p>
      </div>
    </div>
  );
}
