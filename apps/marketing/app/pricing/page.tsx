import type { Metadata } from "next";
import PricingClient from "./pricing-client";

export const metadata: Metadata = {
  title: "Pricing — Zaroda Shop",
  description: "Simple, per-device KES pricing, yearly or monthly — Basic, Standard, Business, School Supplier and School orders only plans with a free 14-day trial, plus an optional online shop.",
  alternates: { canonical: "https://zarodashop.com/pricing" },
};

export default function PricingPage() {
  return <PricingClient />;
}
