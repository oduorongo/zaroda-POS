"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { BottomRibbon } from "@zaroda/ui";

const teamHost = (process.env.NEXT_PUBLIC_TEAM_DOMAIN ?? "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/+$/, "");

/** The bottom ribbon on every screen; on the Team app it also carries ZARODA's WhatsApp and phone numbers. */
export function AppFooter() {
  const path = usePathname() ?? "";
  const [onTeamSite, setOnTeamSite] = useState(false);
  useEffect(() => setOnTeamSite(!!teamHost && window.location.host.toLowerCase() === teamHost), []);
  const team = onTeamSite || path === "/team" || path.startsWith("/team/");

  return (
    <BottomRibbon>
      {team && (
        <span className="block sm:inline">
          <span className="hidden sm:inline"> · </span>
          WhatsApp{" "}
          <a href="https://wa.me/254781230805" target="_blank" rel="noreferrer" className="font-semibold text-white underline">
            0781 230 805
          </a>
          {" · "}Call{" "}
          <a href="tel:+254724282065" className="font-semibold text-white underline">
            0724 282 065
          </a>
        </span>
      )}
    </BottomRibbon>
  );
}
