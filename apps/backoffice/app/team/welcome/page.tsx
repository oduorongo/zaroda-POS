"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ThemeToggle } from "@zaroda/ui";
import { TeamInstall } from "../../../components/team-install";
import { TeamShareButton } from "../../../components/team-share";
import { getTeamSession } from "../../../lib/team-auth";

const NAVY = "#0f1f45";
const GOLD = "#d4af37";
const ORANGE = "#f5820a";

const APPS: [string, string][] = [
  ["ZARODA Shop", "More than a till: a full business system (ERP) with stock, buying, staff and payroll, the books, M-Pesa, eTIMS and an online shop, for retail, restaurants, pharmacies, salons and hotels."],
  ["ZARODA Build", "Projects, BQs, valuations and site records for contractors."],
  ["ZARODA Shamba", "Livestock, milk, eggs, crops, feed and sales for farms."],
  ["ZARODA Rentals", "Properties, tenants, rent and M-Pesa collections for landlords and agents."],
  ["Zaroda School", "School management, signed up through your own link."],
  ["Riders", "Delivery riders for shops selling online."],
];

const JOIN_MESSAGE = `Hello Zaroda, I would like to join the ZARODA sales team as a team member.

Full name:
Phone number:
Email address:
County and town:
Team leader's name (if you have one):`;

const STEPS: [string, string][] = [
  ["Learn", "New here? Read the new member guide: what Zaroda is, your role, how the work flows and eTIMS explained simply."],
  ["Practise", "Every team has training businesses of each type with sample data, so you can demo with confidence."],
  ["Sign up", "Register a business on the owner's own phone or computer - never on yours - agree its monthly price with them and start its free trial."],
  ["Earn", "Earn a share of the subscriptions and online commission your businesses pay, plus a bonus when they pay."],
  ["Track", "See every shop, school and rider you brought in, what you have earned and what has been paid."],
];

/** The Team app's front page, before sign-in. Someone already signed in goes straight to their home. */
export default function TeamWelcomePage() {
  const router = useRouter();

  useEffect(() => {
    if (getTeamSession()) router.replace("/team");
  }, [router]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-40 shadow-md" style={{ background: NAVY }}>
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
          <span className="flex items-center gap-2 text-lg font-bold text-white">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/team-icon-192.png" alt="ZARODA Team" className="h-9 w-9 rounded-lg" />
            <span className="hidden min-[370px]:inline">
              ZARODA <span style={{ color: GOLD }}>Team</span>
            </span>
          </span>
          <span className="flex items-center gap-2">
            <ThemeToggle />
            <TeamShareButton className="whitespace-nowrap rounded-lg border border-white/40 px-3 py-2 text-sm font-semibold text-white hover:bg-white/10" />
            <Link href="/team/login" className="whitespace-nowrap rounded-lg px-4 py-2 text-sm font-semibold text-white" style={{ background: ORANGE }}>
              Sign in
            </Link>
          </span>
        </div>
      </header>

      <section style={{ background: NAVY }}>
        <div className="mx-auto max-w-5xl px-4 pb-14 pt-8 text-white md:pb-20 md:pt-14">
          <p className="text-sm font-semibold uppercase tracking-wide" style={{ color: GOLD }}>
            For Zaroda sales leaders and members
          </p>
          <h1 className="mt-2 max-w-2xl text-3xl font-bold leading-tight sm:text-4xl">Bring businesses onto Zaroda and earn every month they pay.</h1>
          <p className="mt-4 max-w-2xl text-white/80">
            Your work in one app: practise on training accounts, sign up shops, farms, contractors, landlords and schools, and follow your earnings.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/team/login" className="rounded-lg px-5 py-3 font-semibold text-white" style={{ background: ORANGE }}>
              Sign in to your team account
            </Link>
            <a href="#join" className="rounded-lg border border-white/40 px-5 py-3 font-semibold text-white">
              How to join
            </a>
            <Link href="/team/guide" className="rounded-lg border border-white/40 px-5 py-3 font-semibold text-white">
              New member guide
            </Link>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-4 py-10">
        <h2 className="text-xl font-bold">How it works</h2>
        <ol className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {STEPS.map(([title, text], i) => (
            <li key={title} className="rounded-xl border border-border bg-surface p-5 shadow-sm">
              <span className="flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold text-white" style={{ background: ORANGE }}>
                {i + 1}
              </span>
              <h3 className="mt-3 font-semibold">{title}</h3>
              <p className="mt-1 text-sm text-secondary-600">{text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mx-auto max-w-5xl px-4 pb-10">
        <h2 className="text-xl font-bold">What you sell</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {APPS.map(([title, text]) => (
            <div key={title} className="rounded-xl border border-border bg-surface p-5 shadow-sm" style={{ borderTop: `3px solid ${GOLD}` }}>
              <h3 className="font-semibold">{title}</h3>
              <p className="mt-1 text-sm text-secondary-600">{text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-4 pb-10">
        <div className="rounded-xl border border-border bg-surface p-5 shadow-sm">
          <h2 className="text-xl font-bold">Earnings</h2>
          <ul className="mt-3 space-y-1 text-sm text-secondary-600">
            <li>A share of every subscription your businesses pay, and of the online-order commission Zaroda collects from them.</li>
            <li>A bonus for each business when it pays for a year, or on its second monthly payment.</li>
            <li>Team leaders also earn on all their team&apos;s businesses, paid by Zaroda on top.</li>
            <li>Only money Zaroda has actually received counts. Your team&apos;s exact rates show on your home page after you sign in.</li>
          </ul>
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-4 pb-10">
        <TeamInstall />
      </section>

      <section id="join" className="mx-auto max-w-5xl scroll-mt-20 px-4 pb-14">
        <div className="rounded-xl p-6 text-white" style={{ background: NAVY }}>
          <h2 className="text-xl font-bold">Want to join a team?</h2>
          <p className="mt-2 text-sm text-white/80">
            There is no sign-up here. Team leaders are added by Zaroda, and members by their leader, who sends you your sign-in link and a temporary password.
          </p>
          <p className="mt-4 text-sm font-semibold">Send us these details:</p>
          <pre className="mt-2 whitespace-pre-wrap rounded-lg bg-white/10 p-4 font-sans text-sm text-white/90">{JOIN_MESSAGE}</pre>
          <a href={`https://wa.me/254781230805?text=${encodeURIComponent(JOIN_MESSAGE)}`} className="mt-4 inline-block rounded-lg px-5 py-3 font-semibold text-white" style={{ background: ORANGE }}>
            Send on WhatsApp
          </a>
        </div>
      </section>

      <footer className="border-t border-border py-6 text-center text-xs text-secondary-500">© {new Date().getFullYear()} Zaroda Solutions</footer>
    </div>
  );
}
