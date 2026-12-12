"use client";

import { useEffect, useState } from "react";
import { apiGet } from "./api";

/** Screens the free Online Shop only plan does not include (the API refuses them too), with what they are called. */
const PAID_SCREENS: [string, string][] = [
  ["/purchase-orders", "Purchase orders"],
  ["/suppliers", "Suppliers"],
  ["/supplier-bills", "Supplier bills"],
  ["/layaways", "Lipa polepole"],
  ["/roster", "The staff roster"],
  ["/payroll", "Payroll"],
  ["/accounting", "Accounts (books)"],
  ["/expenses", "Expenses"],
  ["/petty-cash", "Petty cash"],
  ["/settings/quickbooks", "QuickBooks Online"],
  ["/import/quickbooks", "Switching from QuickBooks"],
];

export const ONLINE_ONLY = "ONLINE_ONLY";
/** School orders only: no till for counter sales until the business moves to the School Supplier plan. */
export const SCHOOL_ORDERS = "SCHOOL_ORDERS";

/** The feature a back-office path belongs to, when the free plan does not include it. */
export const paidFeature = (path: string) => PAID_SCREENS.find(([p]) => path === p || path.startsWith(`${p}/`))?.[1] ?? null;

let cached: Promise<string | null> | null = null;

/** The business's plan tier, read once per page load (null until known, or for a business without a device plan). */
export function usePlanTier(): string | null {
  const [tier, setTier] = useState<string | null>(null);
  useEffect(() => {
    cached ??= apiGet<{ plan?: { tier: string } | null }>("/organizations/me")
      .then((o) => o.plan?.tier ?? null)
      .catch(() => {
        cached = null;
        return null;
      });
    void cached.then(setTier);
  }, []);
  return tier;
}
