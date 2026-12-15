"use client";

import Link from "next/link";

export const PRICING_PLANS = [
  {
    id: "basic",
    name: "Basic",
    blurb: "One till, one shop. Perfect for a single minimart or agrovet counter.",
    monthly: null,
    annual: null,
    instalments: null,
    features: ["1 device", "1 branch", "M-Pesa STK push", "Offline-capable terminal"],
  },
  {
    id: "standard",
    name: "Standard",
    popular: true,
    blurb: "A few registers, one branch — supermarkets and busier shops.",
    monthly: null,
    annual: null,
    instalments: null,
    features: ["Up to 3 devices", "1 branch", "M-Pesa STK push", "Offline-capable terminal"],
  },
  {
    id: "business",
    name: "Business",
    blurb: "Growing businesses running more than one outlet.",
    monthly: null,
    annual: null,
    instalments: null,
    features: ["Up to 10 devices", "Up to 3 branches", "M-Pesa STK push", "Offline-capable terminal"],
  },
  {
    id: "school-supplier",
    name: "School Supplier",
    blurb: "For suppliers to schools: one yearly fee, paid half in Term 1 and the rest by Term 2, or all at once.",
    monthly: null,
    annual: 12000,
    instalments: "or 2 termly instalments of KES 6,000",
    features: ["Up to 2 devices", "1 branch", "M-Pesa STK push", "Offline-capable terminal"],
  },
  {
    id: "school-orders",
    name: "School orders only",
    blurb: "For school suppliers who keep their own POS at the counter: school orders, invoices and payments on Zaroda.",
    monthly: null,
    annual: 8500,
    instalments: "or 2 termly instalments of KES 4,250",
    features: ["School portal and orders", "Quotes, invoices and statements", "1 branch", "No till: upgrade for counter sales"],
  },
] as const;

const kes = (n: number) => "KES " + n.toLocaleString("en-KE");
const WHATSAPP = `https://wa.me/254781230805?text=${encodeURIComponent("Hello Zaroda, please send me the price of the Zaroda Shop plan for my shop.")}`;

const NAVY = "#0f1f45";
const ORANGE = "#f5820a";

/**
 * The plans, in fixed brand colours so they look the same in light and dark mode. Retail plans (Basic, Standard, Business)
 * show no price in public: "Ask for the price" opens WhatsApp. School plans keep their yearly price.
 */
export default function PricingSection() {
  return (
    <section className="rounded-2xl px-4 py-10 sm:px-6" style={{ background: "#f3f4f8", color: NAVY }}>
      <div className="mx-auto grid max-w-[1200px] gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {PRICING_PLANS.map((p) => {
          const popular = "popular" in p && p.popular;
          return (
            <div
              key={p.id}
              className="flex flex-col rounded-xl bg-white p-5 shadow-sm"
              style={{ border: popular ? `2px solid ${NAVY}` : "1px solid #e2e5ec" }}
            >
              <div className="flex min-h-[24px] flex-wrap gap-1.5">
                {popular && <span className="whitespace-nowrap rounded-full bg-slate-100 px-2.5 py-0.5 text-xs" style={{ color: NAVY }}>Most popular</span>}
              </div>
              <h3 className="mt-2 text-lg font-medium">{p.name}</h3>

              {p.annual === null ? (
                <>
                  <div className="mt-3 text-[22px] font-extrabold leading-tight">Price on request</div>
                  <a href={WHATSAPP} target="_blank" rel="noreferrer" className="mt-1 text-xs font-semibold leading-5" style={{ color: ORANGE }}>
                    Ask for the price on WhatsApp →
                  </a>
                </>
              ) : (
                <>
                  <div className="mt-3 whitespace-nowrap text-[28px] font-extrabold leading-tight">
                    {kes(p.annual)}
                    <span className="text-sm font-normal" style={{ color: ORANGE }}>/year</span>
                  </div>
                  <p className="mt-1 text-xs leading-5 text-slate-500">{p.instalments}</p>
                </>
              )}

              <p className="my-3 text-sm leading-6 text-slate-500">{p.blurb}</p>
              <ul className="mb-5 space-y-1 text-sm leading-7">
                {[...p.features, "Free 14-day trial"].map((f) => (
                  <li key={f}>
                    <span style={{ color: ORANGE }}>✓</span> {f}
                  </li>
                ))}
              </ul>

              <Link
                href={`/signup?plan=${p.id}`}
                className="mt-auto rounded-lg p-3 text-center text-sm font-semibold text-white hover:opacity-90"
                style={{ background: NAVY }}
              >
                Start free trial
              </Link>
            </div>
          );
        })}
      </div>
    </section>
  );
}
