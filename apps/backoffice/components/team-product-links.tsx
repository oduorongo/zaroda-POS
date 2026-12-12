"use client";

import { useEffect, useState } from "react";
import { Button } from "@zaroda/ui";
import { constructionUrl, hasConstructionDomain, hasShambaDomain, shambaUrl } from "../lib/product";
import { signupLink } from "./sales-ref-field";

const MARKETING_URL = (process.env.NEXT_PUBLIC_MARKETING_URL ?? "https://www.zarodashop.com").replace(/\/+$/, "");

/** A member's own sign-up links for shops, ZARODA Build and Shamba: a business that signs up through one is credited to them. */
export function TeamProductLinks({ agentId }: { agentId: string }) {
  const [links, setLinks] = useState<[string, string, string][]>([]);
  const [copied, setCopied] = useState<string | null>(null);

  useEffect(() => {
    setLinks([
      ["ZARODA POS", "shops, restaurants, hotels and other businesses", signupLink(`${MARKETING_URL}/signup`, agentId)],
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
      <p className="font-semibold">Your own sign-up links</p>
      <p className="text-xs text-secondary-500">
        Open your link on the owner&apos;s phone, or send it to them by WhatsApp or SMS. A business that signs up through it is credited to you and
        appears in your Shops list. A shop that signs up this way starts the standard 14-day free trial; to agree a lower monthly price, use{" "}
        <b>Shops → Sign up a shop</b> on the owner&apos;s device instead.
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
