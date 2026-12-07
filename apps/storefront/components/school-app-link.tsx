"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { schoolPortalInfo } from "../lib/school-api";
import { schoolHome } from "./shop-only";

const SCHOOL_APP = (process.env.NEXT_PUBLIC_SCHOOL_APP_URL ?? "https://zarodaschool.com").replace(/\/+$/, "");
const savedKey = (slug: string) => `zaroda-school-app-${slug}`;

/**
 * Schools do not get another app for their suppliers: each supplier's ordering link is kept in the ZARODA SCHOOL app they
 * already have (Supplies). Only for a live supplier link; hidden once added, after "Not now", when opened from the School app (?in=school-app) and on printouts.
 */
export default function SchoolAppLink() {
  const path = usePathname();
  const home = schoolHome(path);
  const slug = home?.slice("/schools/".length) ?? null;
  const [name, setName] = useState<string | null>(null);
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (!slug) return;
    try {
      if (new URLSearchParams(window.location.search).get("in") === "school-app") window.localStorage.setItem(savedKey(slug), "1");
      if (window.localStorage.getItem(savedKey(slug))) return;
    } catch {
      /* private window: just show it */
    }
    schoolPortalInfo(slug)
      .then((p) => {
        if (!p) return;
        setName(p.displayName);
        setShow(true);
      })
      .catch(() => null);
  }, [slug]);

  if (!slug || !show || path?.includes("/print/")) return null;

  const done = () => {
    try {
      window.localStorage.setItem(savedKey(slug), "1");
    } catch {
      /* ignore */
    }
    setShow(false);
  };
  const href = `${SCHOOL_APP}/apps/supplies?add=${encodeURIComponent(slug)}${name ? `&name=${encodeURIComponent(name)}` : ""}`;

  return (
    <div className="mx-auto mb-3 max-w-6xl px-4 print:hidden">
      <div className="flex flex-col gap-3 rounded-xl border-2 bg-surface p-4 text-sm sm:flex-row sm:items-center sm:justify-between" style={{ borderColor: "#d4af37" }}>
        <p className="text-foreground">
          <span className="font-semibold">No extra app needed.</span> Keep {name ?? "this supplier"} in the <span className="font-semibold">ZARODA SCHOOL</span> app, next to
          your school's other apps: tap Supplies there to order.
        </p>
        <span className="flex shrink-0 items-center gap-3">
          <a href={href} onClick={done} className="rounded-md px-3 py-2 font-semibold text-white no-underline" style={{ background: "#0f1f45" }}>
            Add to ZARODA SCHOOL app
          </a>
          <button type="button" onClick={done} className="text-secondary-500 hover:text-foreground">
            Not now
          </button>
        </span>
      </div>
    </div>
  );
}
