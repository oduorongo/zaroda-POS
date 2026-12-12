"use client";

import { useEffect, useState } from "react";
import { apiPost, ApiError } from "../../lib/api";
import { RENTALS_URL } from "../../components/rentals-section";
import { PRICING_PLANS } from "../../components/pricing-section";
import { Button, Input, Label, MAKER_CATEGORY_HINT, SHOP_CATEGORIES } from "@zaroda/ui";

const INDUSTRY_TYPES = [
  { value: "RETAIL", label: "General retail / supermarket / minimart" },
  { value: "RESTAURANT", label: "Restaurant / eatery" },
  { value: "SALON", label: "Salon / spa" },
  { value: "SCHOOL_SUPPLIER", label: "School supplier (sells to schools on credit)" },
  { value: "UNIFORM_MAKER", label: "School uniforms (makes uniforms with tailors, sells to schools)" },
  { value: "HOTEL", label: "Hotel / lodge (rooms, front desk)" },
  { value: "MANUFACTURING", label: "Production (makes what it sells: bakery, juice, soap, tree nursery)" },
  { value: "SERVICE", label: "Service business (garage, repairs, transport)" },
];

/** Business types the free Online Shop only plan is for (the server checks the same). */
const ONLINE_SHOP_TYPES = ["RETAIL"];

/** Business types the School Supplier plan is for; the shop plans (Basic, Standard, Business) are for the rest. Landlords sign up on ZARODA RENTALS. */
const SCHOOL_TYPES = ["SCHOOL_SUPPLIER", "UNIFORM_MAKER"];

/** The category a business type almost always sells in (the API fills in the same); a retail shop picks its own. */
const CATEGORY_FOR: Record<string, string> = { RESTAURANT: "FOOD", SALON: "BEAUTY", SCHOOL_SUPPLIER: "SCHOOL", UNIFORM_MAKER: "FASHION" };

/** Business types that sell on the marketplace and so choose what they sell. */
const SELLS_ONLINE = ["RETAIL", "RESTAURANT", "SALON", "SCHOOL_SUPPLIER", "UNIFORM_MAKER", "MANUFACTURING", "SERVICE"];

type ChosenBilling = "annual" | "monthly";

/** Pricing-page plan ids to API plan tiers (School Supplier goes by business type). */
const TIER: Record<string, "BASIC" | "STANDARD" | "BUSINESS"> = { basic: "BASIC", standard: "STANDARD", business: "BUSINESS" };

/** The plan and billing picked on the pricing page (?plan=standard&billing=annual); null when none or unknown. */
function chosenPlan(search: string): { plan: (typeof PRICING_PLANS)[number]; billing: ChosenBilling } | null {
  const q = new URLSearchParams(search);
  const plan = PRICING_PLANS.find((p) => p.id === q.get("plan"));
  if (!plan) return null;
  const billing: ChosenBilling = plan.monthly === null || q.get("billing") !== "monthly" ? "annual" : "monthly";
  return { plan, billing };
}

const BACKOFFICE_URL = process.env.NEXT_PUBLIC_BACKOFFICE_URL ?? "http://localhost:3003";

interface RegisterResponse {
  accessToken: string;
  organizationId: string;
  orgUserId: string;
  branchId: string;
  terminalId: string;
}

/**
 * Public self-service signup - posts directly to /auth/register, which
 * creates the org, owner account, first branch/terminal, and starts a
 * 14-day BASIC trial subscription (see AuthService.register). Card/plan
 * selection isn't collected here - the trial starts on BASIC and can be
 * upgraded from the back office once KES billing details land there.
 */
export default function SignupClient() {
  const [organizationName, setOrganizationName] = useState("");
  const [industryType, setIndustryType] = useState("RETAIL");
  const [businessCategory, setBusinessCategory] = useState("");
  const asksCategory = SELLS_ONLINE.includes(industryType);
  // A new business type starts on its usual category; a retail shop chooses.
  useEffect(() => setBusinessCategory(CATEGORY_FOR[industryType] ?? ""), [industryType]);
  const [ownerFullName, setOwnerFullName] = useState("");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [ownerPassword, setOwnerPassword] = useState("");
  const [branchName, setBranchName] = useState("");
  const [county, setCounty] = useState("");
  const [subCounty, setSubCounty] = useState("");
  const [chosen, setChosen] = useState<ReturnType<typeof chosenPlan>>(null);
  // Landlords start on the free Bure plan (up to 5 occupied units), not a 14-day trial, so the wording differs.
  const rental = industryType === "RENTAL";
  // A shop on another POS: the free Online Shop only plan, no trial.
  const [onlineOnlyChosen, setOnlineOnly] = useState(false);
  const school = SCHOOL_TYPES.includes(industryType);
  const onlineOnly = onlineOnlyChosen && !rental && !school;
  // A school supplier that keeps its other POS for the counter: School orders only, no till.
  const [schoolOrdersChosen, setSchoolOrders] = useState(false);
  const schoolOrders = schoolOrdersChosen && school;
  const shownPlan = school ? PRICING_PLANS.find((p) => p.id === (schoolOrders ? "school-orders" : "school-supplier")) ?? null : chosen?.plan ?? null;
  const shownBilling = school ? "annual" : chosen?.billing ?? "annual";
  const typeChoices = INDUSTRY_TYPES.filter((t) =>
    onlineOnly
      ? ONLINE_SHOP_TYPES.includes(t.value)
      : !chosen
        ? true
        : chosen.plan.id === "school-supplier" || chosen.plan.id === "school-orders"
          ? SCHOOL_TYPES.includes(t.value)
          : !SCHOOL_TYPES.includes(t.value),
  );

  // Ticking "only the online shop" keeps the business type to the ones with the online shop add-on.
  useEffect(() => {
    if (onlineOnly && !ONLINE_SHOP_TYPES.includes(industryType)) setIndustryType(ONLINE_SHOP_TYPES[0]);
  }, [onlineOnly, industryType]);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("plan") === "online") setOnlineOnly(true);
    const c = chosenPlan(window.location.search);
    setChosen(c);
    // The School Supplier plan is for suppliers to schools.
    if (c?.plan.id === "school-orders") setSchoolOrders(true);
    if (c?.plan.id === "school-supplier" || c?.plan.id === "school-orders") setIndustryType(new URLSearchParams(window.location.search).get("type") === "uniforms" ? "UNIFORM_MAKER" : "SCHOOL_SUPPLIER");
  }, []);

  // A ZARODA team member's link carries ?agent=; without it the owner may type the member's phone or email.
  const [agentLink, setAgentLink] = useState("");
  const [agentTyped, setAgentTyped] = useState("");
  useEffect(() => setAgentLink(new URLSearchParams(window.location.search).get("agent")?.trim() ?? ""), []);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [accessToken, setAccessToken] = useState<string | null>(null);

  // A landlord is handed to ZARODA RENTALS' own site once it has one (its sessions are its own).
  const handoffUrl = accessToken
    ? `${rental && RENTALS_URL ? RENTALS_URL : BACKOFFICE_URL}/auth/callback#token=${encodeURIComponent(accessToken)}&email=${encodeURIComponent(ownerEmail.trim())}`
    : null;

  useEffect(() => {
    if (!handoffUrl) return;
    const timer = setTimeout(() => {
      window.location.href = handoffUrl;
    }, 1500);
    return () => clearTimeout(timer);
  }, [handoffUrl]);

  async function submit() {
    setSubmitting(true);
    setError(null);
    try {
      const response = await apiPost<RegisterResponse>("/auth/register", {
        organizationName: organizationName.trim(),
        industryType,
        businessCategory: asksCategory && businessCategory ? businessCategory : undefined,
        ownerFullName: ownerFullName.trim(),
        ownerEmail: ownerEmail.trim(),
        ownerPassword,
        branchName: branchName.trim(),
        county: county.trim() || undefined,
        subCounty: subCounty.trim() || undefined,
        onlineOnly: onlineOnly || undefined,
        salesRef: agentLink || agentTyped.trim() || undefined,
        ...(schoolOrders ? { planTier: "SCHOOL_ORDERS" } : {}),
        ...(chosen && !onlineOnly && !school && TIER[chosen.plan.id] ? { planTier: TIER[chosen.plan.id], billingChoice: chosen.billing === "annual" ? "ANNUAL" : "MONTHLY" } : {}),
      });
      setAccessToken(response.accessToken);
      setDone(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not create your account - try again.");
    } finally {
      setSubmitting(false);
    }
  }

  const canSubmit =
    (!asksCategory || businessCategory) &&
    organizationName.trim() && ownerFullName.trim() && ownerEmail.trim() && ownerPassword.length >= 8 && branchName.trim();

  if (done) {
    return (
      <main className="mx-auto max-w-md px-6 py-24 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-success-600 text-2xl text-white">✓</div>
        <h1 className="mt-4 text-2xl font-bold text-foreground">
          {rental ? "You’re in — your free landlord account is ready" : onlineOnly ? "You’re in — your free online shop is ready" : "You’re in — 14-day free trial started"}
        </h1>
        <p className="mt-2 text-secondary-500">Taking you to your back office...</p>
        {handoffUrl && (
          <a
            href={handoffUrl}
            className="mt-6 inline-block rounded-md bg-primary-600 px-6 py-3 font-semibold text-white hover:bg-primary-700"
          >
            Go to back office
          </a>
        )}
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-md px-6 py-16">
      <h1 className="text-2xl font-bold text-foreground">{rental ? "Create your free landlord account" : onlineOnly ? "Open your free online shop" : "Start your free trial"}</h1>
      <p className="mt-1 text-sm text-secondary-500">
        {rental
          ? "Free for up to 5 occupied units, no card required. Add your properties and tenants right away, and upgrade only when you need more."
          : onlineOnly
            ? "Free, with no monthly fee: keep your current POS for in-store sales. Shoppers pay a 3% convenience fee on their orders, at most KES 1,230."
            : "14 days, no card required. Set up your first branch and register now."}
      </p>

      {shownPlan && (chosen || school) && !rental && !onlineOnly && (
        <div className="mt-4 rounded-lg border border-primary-600/40 bg-primary-600/5 p-3 text-sm text-foreground">
          <p>
            <b>{shownPlan.name}</b>, billed {shownBilling === "annual" ? "yearly" : "monthly"}:{" "}
            KES {(shownBilling === "annual" ? shownPlan.annual : shownPlan.monthly!).toLocaleString("en-KE")}
            {shownBilling === "annual" ? "/year" : "/mo"}
          </p>
          <p className="mt-0.5 text-xs text-secondary-500">
            {school ? `${shownPlan.instalments.replace(/^or /, "Or ")}, from this term.` : "Free for the first 14 days. You pay only when the trial ends."}
          </p>
        </div>
      )}

      <div className="mt-6 space-y-4">
        <div>
          <Label>Business name</Label>
          <Input value={organizationName} onChange={(e) => setOrganizationName(e.target.value)} placeholder={rental ? "e.g. Mwangi Properties" : "e.g. Mama Njeri's Minimart"} />
        </div>
        <div>
          <Label>Business type</Label>
          <select
            value={industryType}
            onChange={(e) => setIndustryType(e.target.value)}
            className="h-10 w-full rounded-md border border-border bg-surface px-3 text-sm text-foreground"
          >
            {typeChoices.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </div>
        {asksCategory && (
          <div>
            <Label>What do you sell?</Label>
            <select
              value={businessCategory}
              onChange={(e) => setBusinessCategory(e.target.value)}
              className="h-10 w-full rounded-md border border-border bg-surface px-3 text-sm text-foreground"
            >
              <option value="">Choose a category</option>
              {SHOP_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
            </select>
            <p className="mt-1 text-xs text-secondary-500">
              {industryType === "MANUFACTURING" && `${MAKER_CATEGORY_HINT} `}Shoppers on the Zaroda Marketplace find your shop under this category. You can change it later.
            </p>
          </div>
        )}
        {school && (
          <label className="flex items-start gap-2 rounded-md border border-border bg-surface p-3 text-sm text-foreground">
            <input type="checkbox" className="mt-1" checked={schoolOrdersChosen} onChange={(e) => setSchoolOrders(e.target.checked)} />
            <span>
              <b>I already have a POS and only want school orders</b>
              <span className="block text-secondary-500">
                School orders only plan: KES 8,500 a year. Schools order from you on Zaroda, and you keep quotes, invoices and payments here. No till for
                counter cash sales until you upgrade to the School Supplier plan.
              </span>
            </span>
          </label>
        )}
        {!rental && !school && (
          <label className="flex items-start gap-2 rounded-md border border-border bg-surface p-3 text-sm text-foreground">
            <input type="checkbox" className="mt-1" checked={onlineOnlyChosen} onChange={(e) => setOnlineOnly(e.target.checked)} />
            <span>
              <b>I already have a POS and only want the online shop</b>
              <span className="block text-secondary-500">Free Online Shop only plan for retail shops: no tills, no monthly fee. Covers selling online; suppliers, payroll and accounts are on paid plans.</span>
            </span>
          </label>
        )}
        <div>
          <Label>{rental ? "Office or main property name" : "First branch name"}</Label>
          <Input value={branchName} onChange={(e) => setBranchName(e.target.value)} placeholder={rental ? "e.g. Head Office" : "e.g. Main Branch"} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>County</Label>
            <Input value={county} onChange={(e) => setCounty(e.target.value)} placeholder="e.g. Nairobi" />
          </div>
          <div>
            <Label>Sub-county</Label>
            <Input value={subCounty} onChange={(e) => setSubCounty(e.target.value)} placeholder="e.g. Westlands" />
          </div>
        </div>
        <div>
          <Label>Your full name</Label>
          <Input autoComplete="name" value={ownerFullName} onChange={(e) => setOwnerFullName(e.target.value)} />
        </div>
        <div>
          <Label>Email</Label>
          <Input type="email" autoComplete="email" value={ownerEmail} onChange={(e) => setOwnerEmail(e.target.value)} />
        </div>
        <div>
          <Label>Password (min 8 characters)</Label>
          <Input type="password" autoComplete="new-password" value={ownerPassword} onChange={(e) => setOwnerPassword(e.target.value)} />
        </div>
        {agentLink ? (
          <p className="text-sm text-secondary-500">You are signing up with a ZARODA team member, who will help you get started.</p>
        ) : (
          <div>
            <Label>ZARODA team member&apos;s phone or email (optional)</Label>
            <Input value={agentTyped} onChange={(e) => setAgentTyped(e.target.value)} placeholder="If someone from ZARODA helped you" />
          </div>
        )}

        {error && <p className="text-sm text-error-600">{error}</p>}

        <Button onClick={() => void submit()} disabled={submitting || !canSubmit} size="lg" className="w-full">
          {submitting ? "Creating your account..." : rental || onlineOnly ? "Create free account" : "Start free trial"}
        </Button>
      </div>
    </main>
  );
}
