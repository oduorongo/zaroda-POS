"use client";

import { useState } from "react";

const TEXT = "ZARODA Team: the app for Zaroda sales leaders and members. Open it and install it on your phone:";
const teamHost = (process.env.NEXT_PUBLIC_TEAM_DOMAIN ?? "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/+$/, "");

/** The Team app's front page: the team address itself where it has one, else the landing page on this address. */
export const teamShareLink = () =>
  teamHost && window.location.host === teamHost ? `${window.location.origin}/` : `${window.location.origin}/team/welcome`;

/** Shares the Team app link through the phone's share sheet (WhatsApp, SMS...); on a computer it copies the link. */
export function TeamShareButton({ className }: { className?: string }) {
  const [copied, setCopied] = useState(false);

  async function share() {
    const url = teamShareLink();
    if (navigator.share) {
      try {
        await navigator.share({ title: "ZARODA Team", text: TEXT, url });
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
  }

  return (
    <button type="button" onClick={share} className={className}>
      {copied ? "Link copied" : "Share"}
    </button>
  );
}
