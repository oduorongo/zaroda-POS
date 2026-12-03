"use client";

import { useEffect, useState } from "react";
import { Button } from "@zaroda/ui";
import { constructionUrl, hasConstructionDomain, hasShambaDomain, shambaUrl } from "../lib/product";
import { signupLink } from "./sales-ref-field";

/** A member's own sign-up links for ZARODA Build and Shamba: a business that signs up through one is credited to them. */
export function TeamProductLinks({ agentId }: { agentId: string }) {
  const [links, setLinks] = useState<[string, string, string][]>([]);
  const [copied, setCopied] = useState<string | null>(null);

  useEffect(() => {
    setLinks([
      ["ZARODA Build", "contractors", signupLink(constructionUrl(hasConstructionDomain() ? "/signup" : "/construction/signup"), agentId)],
      ["ZARODA Shamba", "farms", signupLink(shambaUrl(hasShambaDomain() ? "/signup" : "/shamba/signup"), agentId)],
    ]);
  }, [agentId]);

  async function share(name: string, url: string) {
    if (navigator.share) {
      try {
        await navigator.share({ title: name, text: `Start your free trial of ${name}:`, url });
      } catch {}
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(url);
    } catch {
      window.prompt("Copy this link", url);
    }
  }

  return (
    <div className="space-y-3 rounded-lg border border-border bg-surface p-4 text-sm">
      <p className="font-semibold">Contractors and farms: your own sign-up links</p>
      <p className="text-xs text-secondary-500">
        ZARODA Build and ZARODA Shamba have their own websites. Open your link on the owner&apos;s phone, or send it to them. A business that signs up
        through it is credited to you and appears in your list below.
      </p>
      {links.map(([name, who, url]) => (
        <div key={name} className="space-y-1">
          <p className="font-medium">
            {name} <span className="font-normal text-secondary-500">for {who}</span>
          </p>
          <p className="break-all font-mono text-xs">{url}</p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => share(name, url)}>{copied === url ? "Copied" : "Share"}</Button>
            <Button size="sm" variant="secondary" onClick={() => navigator.clipboard.writeText(url).then(() => setCopied(url), () => window.prompt("Copy this link", url))}>
              Copy link
            </Button>
          </div>
        </div>
      ))}
    </div>
  );
}
