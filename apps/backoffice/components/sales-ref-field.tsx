"use client";

import { useEffect, useState } from "react";

/** The ZARODA team member behind a sign-up: their link's ?agent=, else the phone or email typed in the box. */
export function useSalesRef() {
  const [link, setLink] = useState("");
  const [typed, setTyped] = useState("");
  useEffect(() => setLink(new URLSearchParams(window.location.search).get("agent")?.trim() ?? ""), []);
  return { link, typed, setTyped, value: link || typed.trim() || undefined };
}

export function SalesRefField({ salesRef, inputClassName }: { salesRef: ReturnType<typeof useSalesRef>; inputClassName: string }) {
  if (salesRef.link) return <p className="text-sm text-secondary-600">You are signing up with a ZARODA team member, who will help you get started.</p>;
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-secondary-600">ZARODA team member&apos;s phone or email (optional)</span>
      <input className={inputClassName} value={salesRef.typed} onChange={(e) => salesRef.setTyped(e.target.value)} placeholder="If someone from ZARODA helped you" />
    </label>
  );
}

/** A team member's own sign-up link for a product's sign-up page (a full address, or a path on this address). */
export const signupLink = (url: string, agentId: string) => `${url.startsWith("http") ? url : `${window.location.origin}${url}`}?agent=${agentId}`;
