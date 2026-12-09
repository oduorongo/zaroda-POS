"use client";

import Link from "next/link";
import { Lock } from "lucide-react";
import type { Session } from "../lib/auth";
import { Nav } from "./nav";

/** What a business on the free Online Shop only plan sees on a screen that plan does not include. */
export function UpgradeScreen({ session, feature }: { session: Session; feature: string }) {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Nav session={session} />
      <main className="mx-auto max-w-xl space-y-4 p-6">
        <div className="space-y-3 rounded-lg border border-border bg-surface p-6">
          <div className="flex items-center gap-2 text-lg font-bold">
            <Lock size={20} style={{ color: "#f5820a" }} aria-hidden /> {feature}: on paid plans
          </div>
          <p className="text-sm text-secondary-600">
            Your free <b>Online Shop only</b> plan covers selling online: products and stock, stock sync with your other POS, online orders and riders, sales and
            sales reports, and KRA eTIMS for your online sales.
          </p>
          <p className="text-sm text-secondary-600">
            To use <b>{feature.toLowerCase()}</b>, and the rest of ZARODA POS (suppliers and purchases, Lipa polepole, roster and payroll, the books of
            accounts), move to a paid plan from <b>Basic</b>. Ask ZARODA or your ZARODA team member. Everything you have already entered stays.
          </p>
          <div className="flex flex-wrap gap-3 pt-1 text-sm">
            <Link href="/online-orders" className="rounded-md bg-primary-600 px-4 py-2 font-semibold text-white hover:bg-primary-700">
              Go to Online Orders
            </Link>
            <Link href="/dashboard" className="rounded-md border border-border px-4 py-2 hover:bg-secondary-500/5">
              Home
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
