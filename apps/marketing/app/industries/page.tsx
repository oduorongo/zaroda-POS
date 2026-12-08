import type { Metadata } from "next";
import Link from "next/link";
import { INDUSTRIES, plain } from "../../lib/industries";
import { rentalsLink } from "../../components/rentals-section";

export const metadata: Metadata = {
  title: "Industries — Zaroda Shop POS & ERP",
  description:
    "Zaroda for your trade: supermarkets, restaurants, pharmacies and agrovets, hotels, salons, school suppliers and online shops. See the screens you will use and every price.",
  alternates: { canonical: "https://zarodashop.com/industries" },
};

const NAVY_GLOSS = "radial-gradient(120% 140% at 15% 0%, #23407e 0%, #142a5c 38%, #0f1f45 70%, #0a1633 100%)";

const NAMES: Record<string, string> = {
  retail: "Supermarkets & shops",
  restaurants: "Restaurants & cafés",
  pharmacies: "Pharmacies & agrovets",
  hotels: "Hotels & lodges",
  salons: "Salons, spas & barbers",
  "school-suppliers": "School suppliers",
  "school-uniforms": "School uniform makers",
  "online-shop": "Online shop",
  "already-have-a-pos": "Already have a POS?",
};

const MORE = [
  { name: "Zaroda Build", who: "Building contractors", href: "https://build.zarodasolutions.app", from: "from KES 1,500/mo" },
  { name: "Zaroda Shamba", who: "Dairy, poultry and crop farms", href: "https://shamba.zarodasolutions.app", from: "free to start" },
  { name: "Zaroda Rentals", who: "Landlords, agents, Airbnb hosts", href: rentalsLink(""), from: "free up to 5 units" },
  { name: "Zaroda School", who: "Schools, Grade 1–12", href: "https://zarodaschool.com", from: "KES 2,400/stream/yr" },
  { name: "Zaroda Books", who: "School bursars, book keepers", href: "https://zarodabooks.com", from: "from KES 480/yr" },
  { name: "Zaroda Sports", who: "Championship organisers", href: "https://zarodasports.live", from: "Inter School free" },
];

export default function IndustriesPage() {
  return (
    <main>
      <section className="relative overflow-hidden text-white" style={{ background: NAVY_GLOSS }}>
        <div className="mx-auto max-w-4xl px-6 py-16 text-center">
          <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-[#d4af37]">Made for your trade</p>
          <h1 className="mt-3 text-4xl font-extrabold tracking-tight sm:text-5xl">Pick your business. See it working.</h1>
          <p className="mx-auto mt-4 max-w-2xl text-lg text-slate-300">
            Each page shows a sample business like yours, the screens you will use, how to start and every price.
          </p>
        </div>
        <div className="absolute inset-x-0 bottom-0 h-1.5" style={{ background: "linear-gradient(90deg, #b38b22, #f6e08a 35%, #d4af37 60%, #f5820a 72%, #ffb057 100%)" }} />
      </section>

      <section className="mx-auto max-w-6xl px-6 py-14">
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {INDUSTRIES.map((i) => (
            <Link
              key={i.slug}
              href={`/industries/${i.slug}`}
              className="group flex flex-col rounded-xl border border-border bg-surface p-5 no-underline shadow-sm transition hover:-translate-y-0.5 hover:border-[#d4af37] hover:shadow-md"
            >
              <span className="text-xs font-semibold uppercase tracking-wider text-[#f5820a]">{i.sample}</span>
              <span className="mt-1 text-lg font-bold text-foreground">{NAMES[i.slug] ?? i.slug}</span>
              <span className="mt-2 text-sm text-secondary-500">{plain(i.sub)}</span>
              <span className="mt-auto pt-4 text-sm font-semibold text-foreground group-hover:underline">See it working →</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="border-t border-border bg-surface py-14">
        <div className="mx-auto max-w-6xl px-6">
          <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-[#f5820a]">More from Zaroda</p>
          <h2 className="mt-2 text-2xl font-bold text-foreground">Not a shop? We have a system for that too.</h2>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {MORE.map((m) => (
              <a key={m.name} href={m.href} className="flex flex-col rounded-xl border border-border bg-background p-5 no-underline transition hover:border-[#d4af37]">
                <span className="text-lg font-bold text-foreground">{m.name}</span>
                <span className="mt-1 text-sm text-secondary-500">{m.who}</span>
                <span className="mt-3 text-sm font-semibold text-[#f5820a]">{m.from} →</span>
              </a>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}
