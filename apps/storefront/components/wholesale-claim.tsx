"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ApiError, claimWholesale } from "../lib/api";
import AuthForm from "./auth-form";
import { useStore } from "./store-provider";

/** A shop's private wholesale link: the shopper signs in, and their account gets that shop's wholesale prices. */
export default function WholesaleClaim({ slug, linkKey }: { slug: string; linkKey: string }) {
  const { ready, token } = useStore();
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const tried = useRef(false);

  useEffect(() => {
    if (!token || !linkKey || tried.current) return;
    tried.current = true;
    claimWholesale(token, slug, linkKey)
      .then((r) => setResult({ ok: true, text: `Done. ${r.shopName} now shows you its wholesale prices, as ${r.customerName}, whenever you are signed in.` }))
      .catch((err) => setResult({ ok: false, text: err instanceof ApiError ? err.message : "Could not open this link. Try again." }));
  }, [token, slug, linkKey]);

  if (!ready) return null;
  return (
    <div className="mx-auto max-w-md space-y-4 py-6">
      <h1 className="text-2xl font-bold">Wholesale prices</h1>
      {!linkKey ? (
        <p className="text-secondary-600">This link is not complete. Open the whole link the shop sent you.</p>
      ) : !token ? (
        <>
          <p className="text-secondary-600">The shop sent you this link so you can buy at its wholesale prices. Sign in or create your account first: the prices are kept on your account.</p>
          <AuthForm />
        </>
      ) : !result ? (
        <p className="text-secondary-600">Opening your wholesale prices...</p>
      ) : (
        <>
          <p className={result.ok ? "rounded-md bg-primary-600/10 p-3" : "rounded-md bg-error-50 p-3 text-error-900"}>{result.text}</p>
          <Link href={`/s/${slug}`} className="inline-block rounded-md bg-primary-600 px-4 py-3 font-semibold text-white hover:bg-primary-700">
            Go to the shop
          </Link>
        </>
      )}
    </div>
  );
}
