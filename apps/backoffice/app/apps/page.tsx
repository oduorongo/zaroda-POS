"use client";

import { useState } from "react";
import { ThemeToggle } from "@zaroda/ui";
import { posUrl } from "../../lib/product";

const BRAND = { navy: "#0f1f45", gold: "#d4af37", orange: "#f5820a" };
const host = (v?: string) => (v ?? "").trim().replace(/^https?:\/\//, "").replace(/\/+$/, "");
/** A product's own address, or its pages on this address when it has none (locally). */
const landing = (domain: string | undefined, local: string) => (host(domain) ? `https://${host(domain)}/` : local);

const APPS = [
  {
    name: "Shop",
    what: "POS & ERP for shops, supermarkets, hotels, restaurants, salons and online shops: the till, stock, buying, staff and payroll, and the books.",
    href: process.env.NEXT_PUBLIC_MARKETING_URL ?? "https://www.zarodashop.com",
  },
  {
    name: "Build",
    what: "Construction: projects, BQs, valuations, site stores, labour and compliance.",
    href: landing(process.env.NEXT_PUBLIC_CONSTRUCTION_DOMAIN, "/construction/welcome?product=construction"),
  },
  {
    name: "Shamba",
    what: "Farms: animals, milk and eggs, crops, feed, workers and selling produce.",
    href: landing(process.env.NEXT_PUBLIC_SHAMBA_DOMAIN, "/shamba/welcome?product=shamba"),
  },
  {
    name: "Rentals",
    what: "Landlords: units, tenants, rent invoices, M-Pesa rent and short stays.",
    href: landing(process.env.NEXT_PUBLIC_RENTALS_DOMAIN, "/rentals/welcome?product=rentals"),
  },
];

const STOREFRONT = (process.env.NEXT_PUBLIC_STOREFRONT_URL ?? "https://shop.zarodashop.com").replace(/\/+$/, "");
const MARKETPLACE = `${STOREFRONT}/`;
/** Not for businesses: the riders who deliver the marketplace's orders. */
const PUBLIC_APPS = [
  {
    name: "Riders",
    for: "For riders",
    what: "Boda, tuk tuk or vehicle: quote for deliveries from shops near you and get paid cash on delivery.",
    href: `${STOREFRONT}/rider`,
    open: "Rider sign-in",
  },
];

/** Shown second on the page, before the business apps: most people who open BIZZ come to shop, and every ZARODA business with an online shop sells here. */
function MarketplaceBanner() {
  return (
    <section className="mt-4 overflow-hidden rounded-xl border-2 bg-surface text-foreground shadow-lg" style={{ borderColor: BRAND.orange }}>
      <div className="p-5">
        <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: BRAND.orange }}>For everyone · no business needed</p>
        <p className="mt-1 text-xl font-extrabold">
          ZARODA <span style={{ color: BRAND.orange }}>Marketplace</span>
        </p>
        <p className="mt-1 text-sm text-secondary-500">
          Shop from local businesses near you, book hotels and find houses to let. Pay with M-Pesa, then collect or have it delivered. Businesses on ZARODA Shop sell here
          too.
        </p>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <a href={MARKETPLACE} className="rounded-lg py-2.5 text-center text-sm font-semibold text-white no-underline" style={{ background: BRAND.orange }}>
            Start shopping
          </a>
          <a href={`${MARKETPLACE}?app=1`} className="rounded-lg border-2 py-2.5 text-center text-sm font-semibold no-underline" style={{ borderColor: BRAND.navy, color: "inherit" }}>
            Get the app
          </a>
        </div>
      </div>
    </section>
  );
}

const SHARE_TEXT = "ZARODA BIZZ: one sign-in for Shop, Build, Shamba and Rentals.";
// Always the main address when there is one, so a link shared from Build or Shamba still opens every app.
const shareLink = () => (/^https?:/.test(posUrl("/apps")) ? posUrl("/apps") : `${window.location.origin}/apps`);

const whatsApp = (e: React.MouseEvent<HTMLAnchorElement>) => {
  e.currentTarget.href = `https://wa.me/?text=${encodeURIComponent(`${SHARE_TEXT} ${shareLink()}`)}`;
};

/** The phone's own share sheet (WhatsApp, SMS...) where there is one; otherwise the link is copied. */
function ShareButton() {
  const [copied, setCopied] = useState(false);
  const share = async () => {
    const url = shareLink();
    if (navigator.share) {
      try {
        await navigator.share({ title: "ZARODA BIZZ", text: SHARE_TEXT, url });
      } catch {}
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      window.prompt("Copy this link", url);
    }
  };
  return (
    <button type="button" onClick={share} className="rounded-lg border border-white/40 px-3 py-1.5 text-sm font-semibold text-white hover:bg-white/10">
      {copied ? "Link copied" : "Share"}
    </button>
  );
}

/** Where the installed ZARODA BIZZ app opens: every ZARODA app, and the one sign-in for all of them. Served on every address. */
export default function AppsPage() {
  return (
    <div
      className="min-h-screen bg-cover bg-fixed bg-center text-foreground"
      style={{
        // the photo of every ZARODA business sits behind the page; navy over it keeps the words and cards readable
        backgroundImage: `linear-gradient(180deg, ${BRAND.navy}e0 0%, ${BRAND.navy}c7 45%, ${BRAND.navy}eb 100%), url(/apps-hero.jpg)`,
        backgroundColor: BRAND.navy,
      }}
    >
      <header className="sticky top-0 z-30 border-b-[3px] text-white shadow-md" style={{ background: BRAND.navy, borderColor: BRAND.orange }}>
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/zaroda-logo-white.png" alt="Zaroda" className="h-10 w-auto" />
          <p className="min-w-0 flex-1 text-center text-xs font-semibold leading-tight sm:text-lg" style={{ color: BRAND.orange }}>
            Empowering businesses with technology<span className="hidden font-normal text-white/80 sm:inline"> · Your whole business in one app</span>
          </p>
          <div className="flex items-center gap-2">
            <ShareButton />
            <ThemeToggle className="text-white hover:bg-white/10 hover:text-white" />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-4xl px-4 py-8">
        <h1 className="text-2xl font-bold text-white">ZARODA BIZZ</h1>
        <p className="mt-1 text-sm text-white/80">One sign-in for every ZARODA business. Pick an app to see what it does, or sign in to yours.</p>
        <a
          href={posUrl("/login")}
          className="mt-5 block rounded-xl p-4 text-center text-lg font-semibold text-white no-underline"
          style={{ background: BRAND.orange }}
        >
          Sign in to my business
        </a>
        <MarketplaceBanner />
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          {APPS.map((a) => (
            <a key={a.name} href={a.href} className="block rounded-xl border border-border bg-surface p-5 text-foreground no-underline shadow-lg hover:border-[#f5820a]">
              <p className="text-lg font-extrabold">
                ZARODA <span style={{ color: BRAND.orange }}>{a.name}</span>
              </p>
              <p className="mt-1 text-sm text-secondary-500">{a.what}</p>
              <p className="mt-3 text-sm font-semibold" style={{ color: BRAND.orange }}>Open {a.name} →</p>
            </a>
          ))}
        </div>
        <h2 className="mt-8 text-lg font-bold text-white">Delivering</h2>
        <p className="mt-1 text-sm text-white/80">No business needed: deliver Marketplace orders as a rider.</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {PUBLIC_APPS.map((a) => (
            <a key={a.name} href={a.href} className="block rounded-xl border border-border bg-surface p-5 text-foreground no-underline shadow-lg hover:border-[#f5820a]">
              <p className="text-xs font-semibold uppercase tracking-wide text-secondary-500">{a.for}</p>
              <p className="mt-1 text-lg font-extrabold">
                ZARODA <span style={{ color: BRAND.orange }}>{a.name}</span>
              </p>
              <p className="mt-1 text-sm text-secondary-500">{a.what}</p>
              <p className="mt-3 text-sm font-semibold" style={{ color: BRAND.orange }}>{a.open} →</p>
            </a>
          ))}
        </div>
        <p className="mt-6 text-center text-sm text-white/80">
          Cashiers: open the till at{" "}
          <a href={process.env.NEXT_PUBLIC_TERMINAL_URL ?? "https://pos.zarodashop.com"} className="underline">
            {host(process.env.NEXT_PUBLIC_TERMINAL_URL ?? "https://pos.zarodashop.com")}
          </a>
          .
        </p>
        <p className="mt-3 text-center text-sm text-white/80">
          Know a business that needs these?{" "}
          <a href={`https://wa.me/?text=${encodeURIComponent(`${SHARE_TEXT} ${posUrl("/apps")}`)}`} onClick={whatsApp} target="_blank" rel="noreferrer" className="font-semibold underline">
            Share on WhatsApp
          </a>
        </p>
      </main>
    </div>
  );
}
