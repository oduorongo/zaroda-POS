"use client";

import { useEffect, useMemo, useState } from "react";
import { getWholesalePrices } from "../lib/api";
import type { Shop } from "../lib/types";
import { useStore } from "./store-provider";

/** The shop with this shopper's wholesale prices in place, when the shop linked their account as a wholesale customer. */
export function useWholesale(shop: Shop): { shop: Shop; wholesaleFor: string | null } {
  const { token } = useStore();
  const [found, setFound] = useState<{ customerName: string; prices: Record<string, number> } | null>(null);
  useEffect(() => {
    let live = true;
    if (!token) {
      setFound(null);
      return;
    }
    getWholesalePrices(token, shop.slug)
      .then((r) => live && setFound(r.wholesale ? { customerName: r.customerName, prices: r.prices } : null))
      .catch(() => live && setFound(null));
    return () => {
      live = false;
    };
  }, [token, shop.slug]);
  const priced = useMemo(
    () =>
      found
        ? { ...shop, products: shop.products.map((p) => ({ ...p, variants: p.variants.map((v) => (v.id in found.prices ? { ...v, price: found.prices[v.id] } : v)) })) }
        : shop,
    [shop, found],
  );
  return { shop: priced, wholesaleFor: found?.customerName ?? null };
}
