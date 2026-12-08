import Hero from "../components/hero";
import type { Metadata } from "next";
import { RentalsSection } from "../components/rentals-section";
import Link from "next/link";
import { Card, CardContent, Badge } from "@zaroda/ui";
import CapabilityGrid from "../components/capability-grid";
import ChooseApp from "../components/choose-app";
import OnlineShopSection from "../components/online-shop-section";
import { ShopSceneIllustration } from "../components/feature-illustrations";

export const metadata: Metadata = {
  title: "Zaroda Shop — POS & ERP for Kenyan Businesses",
  description: "More than a till: Zaroda Shop is a POS and ERP that runs your whole business — sales, stock, buying, staff and payroll, the books, M-Pesa and KRA eTIMS, plus an online shop with rider delivery.",
  alternates: { canonical: "https://zarodashop.com" },
};

const INTEGRATIONS = [
  {
    name: "M-Pesa",
    description: "STK push straight from the till — customers pay on their own phone, the sale confirms itself.",
  },
  {
    name: "SMS & WhatsApp",
    description: "Receipts and low-stock alerts sent via Africa's Talking, no extra app for your staff or customers to install.",
  },
  {
    name: "eTIMS / KRA",
    description: "Every sale sent to KRA eTIMS from the till, and suppliers' eTIMS invoices matched to your bills so you can claim the VAT.",
  },
];

const TRADES: [string, string][] = [
  ["Supermarkets & minimarts", "retail"],
  ["Hardware", "retail"],
  ["Agrovets", "pharmacies"],
  ["Wines & spirits", "retail"],
  ["Restaurants & cafés", "restaurants"],
  ["Pharmacies", "pharmacies"],
  ["Hotels & lodges", "hotels"],
  ["Salons & spas", "salons"],
  ["School suppliers", "school-suppliers"],
  ["School uniform makers", "school-uniforms"],
  ["Online shop", "online-shop"],
  ["Already have a POS?", "already-have-a-pos"],
];

const STEPS = [
  {
    step: "1",
    title: "Sign up",
    description: "Create your account and first branch in a couple of minutes — no card required.",
  },
  {
    step: "2",
    title: "Set up your shop",
    description: "Add products, staff PINs, and pricing. Import your stock list or start from scratch.",
  },
  {
    step: "3",
    title: "Start selling",
    description: "Open the till on any tablet or phone. Sales sync automatically, online or off.",
  },
];

export default function LandingPage() {
  return (
    <main>
      <Hero />

      <ChooseApp />

      <section className="border-y border-border bg-surface py-8">
        <div className="mx-auto max-w-5xl px-6 text-center">
          <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-[#f5820a]">Made for your trade</p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {TRADES.map(([t, slug]) => (
              <Link
                key={t}
                href={`/industries/${slug}`}
                className="rounded-full border border-border bg-background px-4 py-1.5 text-sm font-medium text-foreground no-underline hover:border-[#d4af37]"
              >
                {t}
              </Link>
            ))}
          </div>
        </div>
      </section>

      <CapabilityGrid />

      <OnlineShopSection />

      <RentalsSection />

      <section className="border-t border-border bg-surface py-16">
        <div className="mx-auto max-w-6xl px-6">
          <div className="mx-auto max-w-2xl text-center">
            <Badge variant="primary">Integrations</Badge>
            <h2 className="mt-3 text-2xl font-bold text-foreground">Connected to what Kenyan shops actually use</h2>
            <p className="mt-2 text-secondary-500">No middleman apps to set up — these run on the same account as your till and your books.</p>
          </div>
          <div className="mt-10 grid gap-6 sm:grid-cols-3">
            {INTEGRATIONS.map((i) => (
              <Card key={i.name}>
                <CardContent>
                  <div className="flex h-10 w-10 items-center justify-center rounded-md bg-accent-500/10 text-sm font-bold text-accent-600">
                    {i.name.charAt(0)}
                  </div>
                  <h3 className="mt-3 font-semibold text-foreground">{i.name}</h3>
                  <p className="mt-1.5 text-sm text-secondary-500">{i.description}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      <section className="py-16">
        <div className="mx-auto max-w-6xl px-6">
          <h2 className="text-center text-2xl font-bold text-foreground">How it works</h2>
          <div className="mt-10 grid gap-8 sm:grid-cols-3">
            {STEPS.map((s) => (
              <div key={s.step} className="text-center">
                <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-primary-600 font-bold text-white">
                  {s.step}
                </div>
                <h3 className="mt-4 font-semibold text-foreground">{s.title}</h3>
                <p className="mt-1.5 text-sm text-secondary-500">{s.description}</p>
              </div>
            ))}
          </div>
          <div className="mx-auto mt-12 max-w-3xl overflow-hidden rounded-lg border border-border">
            <ShopSceneIllustration className="h-auto w-full" />
          </div>
        </div>
      </section>

      <section className="border-t border-border bg-surface py-16 text-center">
        <div className="mx-auto max-w-3xl px-6">
          <h2 className="text-2xl font-bold text-foreground">Ready to see it on your own till?</h2>
          <p className="mt-2 text-secondary-500">Set up in minutes — your first branch and register are ready before your first sale.</p>
          <Link href="/signup" className="mt-6 inline-block rounded-md bg-primary-600 px-6 py-3 font-semibold text-white hover:bg-primary-700">
            Start free trial
          </Link>
        </div>
      </section>
    </main>
  );
}
