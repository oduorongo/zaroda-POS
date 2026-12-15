import type { Metadata } from "next";
import PricingClient from "./pricing-client";

export const metadata: Metadata = {
  title: "Plans — Zaroda Shop",
  description: "Basic, Standard, Business, School Supplier and School orders only plans, each with a free 14-day trial, plus an optional online shop.",
  alternates: { canonical: "https://zarodashop.com/pricing" },
};

export default function PricingPage() {
  return <PricingClient />;
}
