"use client";

import Link from "next/link";
import PricingSection from "../../components/pricing-section";

/** The plans (Annual / Monthly) and the Online Shop add-on. */
export default function PricingClient() {
  return (
    <main className="mx-auto max-w-6xl px-6 py-16">
      <div className="text-center">
        <h1 className="text-3xl font-bold text-foreground">Simple, per-device pricing</h1>
        <p className="mt-2 text-secondary-500">Pay in KES, yearly or monthly (school suppliers pay yearly). Cancel anytime. Add the online shop whenever you are ready.</p>
      </div>

      <div className="mt-12">
        <PricingSection />
      </div>
      <section id="online-shop" className="mt-16 rounded-xl border border-[#d4af37]/60 bg-surface p-6 sm:p-8">
        <span className="text-xs font-semibold uppercase tracking-wider text-[#f5820a]">Add-on</span>
        <h2 className="mt-1 text-2xl font-bold text-foreground">Online Shop</h2>
        <p className="mt-2 text-secondary-500">
          Sell your till stock online, take M-Pesa payments and offer delivery by riders. Switch it on for your business whenever you are ready.
        </p>
        <p className="mt-4 text-3xl font-bold text-foreground">
          No commission
          <span className="text-sm font-normal text-secondary-500"> - shoppers pay a 3% convenience fee on top of their order (at most KES 1,230)</span>
        </p>
        <ul className="mt-4 grid gap-2 text-sm text-secondary-600 sm:grid-cols-2">
          <li>✓ Nothing is taken from your sales: the 3% convenience fee (never more than KES 1,230) is paid by your shopper, on top of the price</li>
          <li>✓ Delivery fees are not charged commission, and Zaroda takes no cut of them</li>
          <li>✓ Shoppers pay you directly, through Tuma or your own M-Pesa Paybill or Till, not through us</li>
          <li>✓ Online orders appear as normal sales in your reports</li>
          <li>✓ Your own riders, or Zaroda&apos;s approved rider pool</li>
          <li>✓ You collect the fee with the payment and send the day&apos;s total to Zaroda by M-Pesa, with reminders</li>
        </ul>
        <p className="mt-4 text-sm text-secondary-500">
          If a monthly invoice stays unpaid, your online shop is paused until it is settled. Your till keeps working as normal.
          To switch the add-on on, contact Zaroda after you sign up.
        </p>
        <div className="mt-6 rounded-lg border border-border bg-background p-4">
          <h3 className="text-lg font-bold text-foreground">Already have a POS? Online Shop only: KES 0</h3>
          <p className="mt-1 text-sm text-secondary-500">
            Keep selling in-store on your current system and sell online with Zaroda for free: no monthly fee, no tills. Your online shop is on from the
            day you sign up; you add your products and prices in the back office. Zaroda earns only the 3% convenience fee your shoppers pay.
          </p>
          <p className="mt-2 text-sm text-secondary-500">
            Included: products and stock, stock sync with your other POS, online orders and riders, sales reports, and KRA eTIMS for your online sales.
            Suppliers and purchases, Lipa polepole, roster and payroll, and the books of accounts come with the paid plans.
          </p>
          <Link href="/signup?plan=online" className="mt-3 inline-block rounded-md bg-primary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-700">
            Sign up free
          </Link>
        </div>
      </section>
    </main>
  );
}
