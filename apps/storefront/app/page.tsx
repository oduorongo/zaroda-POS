import Link from "next/link";
import { SHOP_CATEGORIES, shopCategoryLabel } from "@zaroda/ui";
import CountyBar from "../components/county-bar";
import ShopGrid from "../components/shop-grid";
import { listShops } from "../lib/api";
import type { ShopSummary } from "../lib/types";

// Re-fetched at most every 30s (see lib/api.ts) - a shop that goes live or
// sells out shows up quickly without hitting the API on every visit.
export const revalidate = 30;

/** The home page link for a search and a category, either left out when empty. */
function hrefFor(q: string | undefined, cat: string | undefined) {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (cat) params.set("cat", cat);
  const query = params.toString();
  return query ? `/?${query}` : "/";
}

export default async function HomePage(props: { searchParams: Promise<{ q?: string; cat?: string }> }) {
  const searchParams = await props.searchParams;
  const q = searchParams.q?.trim() || undefined;
  const catLabel = shopCategoryLabel(searchParams.cat);
  const cat = catLabel ? searchParams.cat : undefined;
  let found: ShopSummary[] = [];
  let failed = false;
  try {
    found = await listShops(q);
  } catch {
    failed = true;
  }

  // Every category with a shop in it gets a chip with its count; the one picked filters the list.
  const counts = new Map<string, number>();
  for (const s of found) if (s.category) counts.set(s.category, (counts.get(s.category) ?? 0) + 1);
  const chips = SHOP_CATEGORIES.filter((c) => counts.has(c.value) || c.value === cat);
  const shops = cat ? found.filter((s) => s.category === cat) : found;
  const heading = [catLabel, q ? `matching "${q}"` : null].filter(Boolean).join(" ");

  return (
    <div className="space-y-8">
      <section className="rounded-xl bg-primary-600 px-6 py-10 text-white">
        <h1 className="text-3xl font-bold sm:text-4xl">Shop local. Pay with M-Pesa.</h1>
        <p className="mt-2 max-w-xl text-primary-50">
          Order from shops near you, pay straight from your phone, then pick up in store or have it delivered.
        </p>
        <form action="/" className="mt-6 flex max-w-xl gap-2">
          {cat && <input type="hidden" name="cat" value={cat} />}
          <input
            name="q"
            defaultValue={q}
            placeholder="Search by shop, estate or county"
            aria-label="Search shops"
            className="min-w-0 flex-1 rounded-md px-4 py-3 text-base text-slate-900"
          />
          <button type="submit" className="rounded-md bg-slate-900 px-5 py-3 font-semibold hover:bg-slate-800">
            Search
          </button>
        </form>
      </section>

      {chips.length > 0 && (
        <nav aria-label="Shop categories" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          <Link
            href={hrefFor(q, undefined)}
            aria-current={!cat ? "page" : undefined}
            className={`shrink-0 rounded-full border px-3 py-1.5 text-sm ${!cat ? "border-primary-600 bg-primary-600 text-white" : "border-border bg-surface hover:border-primary-600"}`}
          >
            All shops
          </Link>
          {chips.map((c) => (
            <Link
              key={c.value}
              href={hrefFor(q, c.value)}
              aria-current={c.value === cat ? "page" : undefined}
              className={`shrink-0 rounded-full border px-3 py-1.5 text-sm ${c.value === cat ? "border-primary-600 bg-primary-600 text-white" : "border-border bg-surface hover:border-primary-600"}`}
            >
              {c.label} <span className={c.value === cat ? "text-primary-50" : "text-secondary-500"}>{counts.get(c.value) ?? 0}</span>
            </Link>
          ))}
        </nav>
      )}

      <CountyBar />

      <section aria-labelledby="shops-heading">
        <h2 id="shops-heading" className="mb-4 text-xl font-semibold">
          {heading ? `Shops: ${heading}` : "Shops"}
        </h2>
        {failed ? (
          <p className="rounded-md border border-border bg-surface p-6 text-center text-secondary-500">
            We couldn&apos;t load the shops just now. Please refresh in a moment.
          </p>
        ) : shops.length === 0 ? (
          <p className="rounded-md border border-border bg-surface p-6 text-center text-secondary-500">
            {q || cat ? (
              <>
                No shops match your search.{" "}
                {cat && (
                  <Link href={hrefFor(q, undefined)} className="text-primary-600 underline">
                    See all categories
                  </Link>
                )}
              </>
            ) : (
              "No shops are open yet - check back soon."
            )}
          </p>
        ) : (
          <ShopGrid shops={shops} />
        )}
      </section>
    </div>
  );
}
