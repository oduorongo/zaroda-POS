"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { RibbonLink, ThemeToggle, TopRibbon } from "@zaroda/ui";
import { GuideMarkdown, slug } from "../../../components/construction/guide-markdown";
import { getSession } from "../../../lib/auth";

/** eTIMS explained for owners and managers (public/guides/etims.md), open to everyone so it can be shared. */
export default function EtimsGuidePage() {
  const [source, setSource] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    setSignedIn(!!getSession());
    fetch("/guides/etims.md")
      .then((r) => (r.ok ? r.text() : Promise.reject()))
      .then((md) => setSource(md.replace(/^# .*\n/, "")))
      .catch(() => setFailed(true));
  }, []);

  const home = signedIn ? "/dashboard" : "/login";
  const sections = source ? (source.match(/^## .+$/gm) ?? []).map((m) => m.slice(3).trim()) : [];
  return (
    <div className="min-h-screen bg-background text-foreground">
      <TopRibbon appName="Zaroda Shop" homeHref={home} LinkComponent={Link}>
        <RibbonLink href={home} LinkComponent={Link}>{signedIn ? "Back office" : "Sign in"}</RibbonLink>
        <RibbonLink href="/guide" LinkComponent={Link}>User guide</RibbonLink>
        <ThemeToggle />
      </TopRibbon>
      <div className="px-3 py-8 sm:px-6 sm:py-12" style={{ background: "linear-gradient(180deg, #0f1f45 0, #0f1f45 220px, transparent 220px)" }}>
        <div className="mx-auto max-w-3xl">
          <p className="text-sm font-semibold uppercase tracking-widest text-[#d4af37]">For owners and managers</p>
          <h1 className="mt-1 text-3xl font-bold text-white sm:text-4xl">eTIMS explained</h1>
          <p className="mt-2 max-w-xl text-white/85">What eTIMS is, why it does not make you charge VAT, how it helps your business, and how Zaroda sends your sales to KRA for you.</p>
          <article className="mt-6 rounded-2xl border border-border bg-surface p-5 shadow-xl sm:p-10">
            {failed && <p className="text-sm text-red-700">The guide could not be loaded. Refresh to try again.</p>}
            {!source && !failed && <p className="text-sm text-secondary-500">Loading...</p>}
            {sections.length > 0 && (
              <nav className="mb-4 flex flex-wrap gap-2 text-xs">
                {sections.map((s) => (
                  <a key={s} href={`#${slug(s)}`} className="rounded-full border border-border px-3 py-1 no-underline hover:bg-secondary-500/10" style={{ color: "var(--con-ink)" }}>
                    {s}
                  </a>
                ))}
              </nav>
            )}
            {source && <GuideMarkdown source={source} />}
          </article>
        </div>
      </div>
    </div>
  );
}
