"use client";

import { MarketingKit } from "@zaroda/ui";
import { TeamShell } from "../../../components/team-shell";

export default function TeamFlyersPage() {
  return (
    <TeamShell active="flyers">
      {() => (
        <>
          <div>
            <h1 className="text-xl font-bold">Flyers</h1>
            <p className="mt-1 text-sm text-secondary-500">Show these to business owners. Tap Share to send one on WhatsApp.</p>
          </div>
          <MarketingKit base="/marketing-kit" />
        </>
      )}
    </TeamShell>
  );
}
