"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { MarketingKit } from "@zaroda/ui";
import { getSession, type Session } from "../../lib/auth";
import { Nav } from "../../components/nav";

const KIT = `${(process.env.NEXT_PUBLIC_TEAM_URL || process.env.NEXT_PUBLIC_BACKOFFICE_URL || "https://app.zarodashop.com").replace(/\/+$/, "")}/marketing-kit`;

export default function MarketingPage() {
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);

  useEffect(() => {
    const s = getSession();
    if (!s) router.replace("/login");
    else setSession(s);
  }, [router]);

  if (!session) return null;
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Nav session={session} />
      <main className="mx-auto max-w-6xl space-y-4 p-6">
        <div>
          <h1 className="text-2xl font-bold">Marketing materials</h1>
          <p className="text-sm text-secondary-500">The same flyers your sales teams see on the Flyers page of the ZARODA Team app.</p>
        </div>
        <MarketingKit base={KIT} />
      </main>
    </div>
  );
}
