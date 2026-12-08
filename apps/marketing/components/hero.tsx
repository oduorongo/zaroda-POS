import Link from "next/link";

const NAVY = "#0f1f45";
const GOLD = "#d4af37";
const GOLD_METAL = "linear-gradient(180deg, #f6e08a 0%, #e2c158 38%, #d4af37 55%, #b38b22 100%)";
const ORANGE_GLOSS = "linear-gradient(180deg, #ffb057 0%, #f5820a 55%, #dc6a00 100%)";
const NAVY_GLOSS = "radial-gradient(120% 140% at 15% 0%, #23407e 0%, #142a5c 38%, #0f1f45 70%, #0a1633 100%)";
const BAR_GLOSS = "linear-gradient(180deg, #24407a 0%, #0f1f45 60%, #0b1838 100%)";
const metalText = { background: GOLD_METAL, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent" } as const;

const PAYMENTS = [
  { label: "M-Pesa", amount: "51,450", width: "61%", color: "linear-gradient(180deg, #2c4c8c, #0f1f45)" },
  { label: "Cash", amount: "29,500", width: "35%", color: GOLD_METAL },
  { label: "Credit", amount: "3,400", width: "4%", color: ORANGE_GLOSS },
];

const BEST = [
  ["Sugar 2kg", "48", "15,840"],
  ["Unga 2kg", "61", "10,980"],
  ["Cooking oil 1L", "25", "8,250"],
];

/** A sample day at a shop, the same one the printed flyers show: what the owner sees on their phone. Fixed brand colours, so it looks the same in dark mode. */
function SampleScreen() {
  return (
    <div className="relative mx-auto w-full max-w-md lg:mr-0">
      <div className="absolute -inset-6 rounded-[2rem] opacity-60 blur-2xl" style={{ background: "radial-gradient(closest-side, rgba(212,175,55,.35), transparent)" }} aria-hidden="true" />
      <div className="relative overflow-hidden rounded-2xl text-left ring-1 ring-white/20" style={{ color: NAVY, background: "linear-gradient(180deg, #fff 0%, #f7f9fc 100%)", boxShadow: "0 30px 60px -20px rgba(0,0,0,.6), 0 12px 24px -12px rgba(0,0,0,.4), inset 0 1px 0 #fff" }}>
        <div className="flex items-center justify-between px-4 py-2.5 text-sm font-bold text-white" style={{ background: BAR_GLOSS, boxShadow: "inset 0 1px 0 rgba(255,255,255,.18)" }}>
          <span>Today · Sinakuru Supermarket</span>
          <span className="text-xs font-semibold" style={metalText}>on your phone</span>
        </div>
        <div className="p-4">
          <div className="grid grid-cols-3 gap-2">
            {[
              ["Sales today", "84,350", "▲ 12% vs last Tue"],
              ["Receipts", "412", "2 tills"],
              ["Gross profit", "17,920", "21% margin"],
            ].map(([k, v, n]) => (
              <div key={k} className="rounded-lg p-2.5" style={{ background: "linear-gradient(180deg, #f8f9fc 0%, #eaeef6 100%)", boxShadow: "inset 0 1px 0 #fff, 0 1px 2px rgba(15,31,69,.08)" }}>
                <div className="text-[11px] text-slate-500">{k}</div>
                <div className="text-lg font-extrabold leading-tight">{v}</div>
                <div className="text-[10px] font-semibold text-green-700">{n}</div>
              </div>
            ))}
          </div>
          <div className="mt-3 space-y-1.5">
            {PAYMENTS.map((p) => (
              <div key={p.label} className="grid grid-cols-[4.5rem_1fr_3.5rem] items-center gap-2 text-xs">
                <span className="text-slate-600">{p.label}</span>
                <span className="h-2.5 overflow-hidden rounded bg-slate-100 shadow-[inset_0_1px_2px_rgba(15,31,69,.15)]">
                  <span className="block h-full rounded" style={{ width: p.width, background: p.color }} />
                </span>
                <span className="text-right font-bold">{p.amount}</span>
              </div>
            ))}
          </div>
          <table className="mt-3 w-full text-xs">
            <thead>
              <tr className="text-left text-[11px] text-slate-500">
                <th className="pb-1 font-medium">Best sellers</th>
                <th className="pb-1 text-right font-medium">Qty</th>
                <th className="pb-1 text-right font-medium">KES</th>
              </tr>
            </thead>
            <tbody>
              {BEST.map(([i, q, k]) => (
                <tr key={i} className="border-t border-slate-100">
                  <td className="py-1">{i}</td>
                  <td className="py-1 text-right">{q}</td>
                  <td className="py-1 text-right">{k}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-3 rounded-md border-l-4 bg-red-50 px-3 py-2 text-xs text-red-800" style={{ borderColor: "#c0392b" }}>
            <b>Reorder:</b> Sugar 2kg, 6 left. The purchase order is ready.
          </div>
        </div>
      </div>
    </div>
  );
}

/** The opening of the home page, in the same navy, gold and orange as the printed flyers. */
export default function Hero() {
  return (
    <section className="relative overflow-hidden text-white" style={{ background: NAVY_GLOSS }}>
      <div
        className="pointer-events-none absolute inset-0"
        style={{ background: "linear-gradient(115deg, transparent 0 46%, rgba(255,255,255,.06) 46% 58%, transparent 58%), radial-gradient(50% 80% at 90% 0%, rgba(212,175,55,.18), transparent 70%)" }}
        aria-hidden="true"
      />
      <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-6 pb-20 pt-14 lg:grid-cols-[1.05fr_1fr] lg:pb-24 lg:pt-20">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-[0.16em]" style={metalText}>
            Zaroda Shop · POS for Kenyan businesses
          </p>
          <h1 className="mt-4 text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl">
            Know every shilling and every item in your shop, <span style={metalText}>even when you are away.</span>
          </h1>
          <p className="mt-5 max-w-xl text-lg text-slate-300">
            A till that takes M-Pesa, works offline and counts your stock for you, with the reports on your phone.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/signup" className="rounded-lg px-6 py-3 font-semibold text-white no-underline transition hover:-translate-y-0.5 hover:brightness-110" style={{ background: ORANGE_GLOSS, boxShadow: "0 10px 24px -8px rgba(245,130,10,.65), inset 0 1px 0 rgba(255,255,255,.45)" }}>
              Start your free 14-day trial
            </Link>
            <Link href="/pricing" className="rounded-lg border border-white/30 bg-white/10 px-6 py-3 font-semibold text-white no-underline backdrop-blur-sm transition hover:bg-white/20" style={{ boxShadow: "inset 0 1px 0 rgba(255,255,255,.25)" }}>
              See pricing
            </Link>
          </div>
          <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm text-slate-300">
            {["No card needed", "M-Pesa STK push", "KRA eTIMS", "Works offline"].map((t) => (
              <li key={t}>
                <span className="mr-1.5 font-bold" style={{ color: GOLD }}>✓</span>
                {t}
              </li>
            ))}
          </ul>
        </div>
        <SampleScreen />
      </div>
      <div className="absolute inset-x-0 bottom-0 h-1.5" style={{ background: "linear-gradient(90deg, #b38b22, #f6e08a 35%, #d4af37 60%, #f5820a 72%, #ffb057 100%)" }} />
    </section>
  );
}
