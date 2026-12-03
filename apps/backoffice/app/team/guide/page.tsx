"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { RibbonLink, ThemeToggle, TopRibbon } from "@zaroda/ui";
import { GuideMarkdown, slug } from "../../../components/construction/guide-markdown";
import { getTeamSession } from "../../../lib/team-auth";

/** The new-member guide (public/guides/team.md), open before sign-in so recruits can read it first. */
export default function TeamGuidePage() {
  const [source, setSource] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    setSignedIn(!!getTeamSession());
    fetch("/guides/team.md")
      .then((r) => (r.ok ? r.text() : Promise.reject()))
      .then(setSource)
      .catch(() => setFailed(true));
  }, []);

  const home = signedIn ? "/team" : "/team/welcome";
  const sections = source ? (source.match(/^## .+$/gm) ?? []).map((m) => m.slice(3).trim()) : [];
  return (
    <div className="min-h-screen bg-background text-foreground">
      <TopRibbon appName="Team" homeHref={home} LinkComponent={Link}>
        <RibbonLink href={home} LinkComponent={Link}>{signedIn ? "Home" : "Back"}</RibbonLink>
        {!signedIn && <RibbonLink href="/team/login" LinkComponent={Link}>Sign in</RibbonLink>}
        <ThemeToggle />
      </TopRibbon>
      <div className="px-3 py-8 sm:px-6 sm:py-12" style={{ background: "linear-gradient(180deg, #0f1f45 0, #0f1f45 220px, transparent 220px)" }}>
        <div className="mx-auto max-w-3xl">
          <p className="text-sm font-semibold uppercase tracking-widest text-[#d4af37]">ZARODA Team</p>
          <h1 className="mt-1 text-3xl font-bold text-white sm:text-4xl">New member guide</h1>
          <p className="mt-2 max-w-xl text-white/85">What Zaroda is and why it is more than a till, your role, the problems we solve, how each type of business works, how your work flows, and eTIMS explained simply.</p>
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
