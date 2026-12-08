import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { INDUSTRIES, industry, plain, href } from "../../../lib/industries";
import "./mock.css";
import "./industry.css";

const NAVY_GLOSS = "radial-gradient(120% 140% at 15% 0%, #23407e 0%, #142a5c 38%, #0f1f45 70%, #0a1633 100%)";
const SHEEN = "linear-gradient(115deg, transparent 0 46%, rgba(255,255,255,.06) 46% 58%, transparent 58%), radial-gradient(50% 80% at 90% 0%, rgba(212,175,55,.18), transparent 70%)";
const ORANGE_GLOSS = "linear-gradient(180deg, #ffb057 0%, #f5820a 55%, #dc6a00 100%)";
const WHATSAPP = "https://wa.me/254781230805";

export function generateStaticParams() {
  return INDUSTRIES.map((i) => ({ slug: i.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const i = industry((await params).slug);
  if (!i) return {};
  return {
    title: `${plain(i.eyebrow).replace(/^Zaroda (POS|Online Shop) · /, "")} | Zaroda Shop`,
    description: plain(i.sub),
    alternates: { canonical: `https://zarodashop.com/industries/${i.slug}` },
  };
}

/** An industry page, built from that industry's printed flyer: the same headline, sample screens, steps and prices. */
export default async function IndustryPage({ params }: { params: Promise<{ slug: string }> }) {
  const i = industry((await params).slug);
  if (!i) notFound();

  return (
    <main>
      <section className="relative overflow-hidden text-white" style={{ background: NAVY_GLOSS }}>
        <div className="pointer-events-none absolute inset-0" style={{ background: SHEEN }} aria-hidden="true" />
        <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-6 pb-16 pt-12 lg:grid-cols-[1fr_1.05fr] lg:pb-20 lg:pt-16">
          <div>
            <p className="ind-metal text-xs font-extrabold uppercase tracking-[0.16em]" dangerouslySetInnerHTML={{ __html: i.eyebrow }} />
            <h1
              className={`ind-h1 mt-4 font-extrabold leading-tight tracking-tight ${i.quote ? "text-3xl italic sm:text-4xl" : "text-4xl sm:text-5xl"}`}
              dangerouslySetInnerHTML={{ __html: i.headline }}
            />
            <p className="ind-sub mt-5 max-w-xl text-lg text-slate-300" dangerouslySetInnerHTML={{ __html: i.sub }} />
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                href={href(i.url)}
                className="rounded-lg px-6 py-3 font-semibold text-white no-underline transition hover:-translate-y-0.5 hover:brightness-110"
                style={{ background: ORANGE_GLOSS, boxShadow: "0 10px 24px -8px rgba(245,130,10,.65), inset 0 1px 0 rgba(255,255,255,.45)" }}
              >
                {i.cta}
              </Link>
              <a
                href={WHATSAPP}
                className="rounded-lg border border-white/30 bg-white/10 px-6 py-3 font-semibold text-white no-underline transition hover:bg-white/20"
                style={{ boxShadow: "inset 0 1px 0 rgba(255,255,255,.25)" }}
              >
                Free demo on WhatsApp
              </a>
            </div>
          </div>
          <div className="min-w-0">
            <p className="mb-3 text-xs font-extrabold uppercase tracking-[0.14em] text-[#d4af37]">
              {i.demoLabel ?? "See it working"} · <span className="text-white">{i.sample}</span>
            </p>
            <div className="ind-mock-frame overflow-x-auto rounded-2xl bg-white p-4 shadow-2xl ring-1 ring-white/20">
              <div className="ind-mock" dangerouslySetInnerHTML={{ __html: i.mock }} />
            </div>
          </div>
        </div>
        <div className="absolute inset-x-0 bottom-0 h-1.5" style={{ background: "linear-gradient(90deg, #b38b22, #f6e08a 35%, #d4af37 60%, #f5820a 72%, #ffb057 100%)" }} />
      </section>

      <section className="mx-auto max-w-6xl px-6 py-14">
        <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-[#f5820a]">What you get</p>
        <ul className="mt-5 grid gap-3 sm:grid-cols-2">
          {i.gets.map((g) => (
            <li key={g} className="flex gap-3 rounded-xl border border-border bg-surface p-4 text-foreground shadow-sm">
              <span
                className="mt-0.5 flex h-6 w-6 flex-none items-center justify-center rounded-full text-xs font-extrabold text-[#e2c158]"
                style={{ background: "radial-gradient(circle at 35% 30%, #34539a, #0f1f45 70%)" }}
              >
                ✓
              </span>
              <span className="ind-get" dangerouslySetInnerHTML={{ __html: g }} />
            </li>
          ))}
        </ul>
      </section>

      <section className="border-y border-border bg-surface py-14">
        <div className="mx-auto max-w-6xl px-6">
          <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-[#f5820a]">{i.stepsTitle ?? "Start in 4 steps"}</p>
          <ol className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {i.steps.map(([t, d], n) => (
              <li key={t} className="rounded-xl border border-border bg-background p-5 shadow-sm">
                <span
                  className="flex h-9 w-9 items-center justify-center rounded-full font-extrabold text-white"
                  style={{ background: ORANGE_GLOSS, boxShadow: "inset 0 1px 0 rgba(255,255,255,.5)" }}
                >
                  {n + 1}
                </span>
                <h3 className="mt-3 font-bold text-foreground">{t}</h3>
                <p className="mt-1 text-sm text-secondary-500">{d}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 py-14">
        <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-[#f5820a]">Price plans (KES)</p>
        <div className={`mt-6 grid gap-4 sm:grid-cols-2 ${i.plans.length >= 4 ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}>
          {i.plans.map((p) => {
            const pop = !!p.popular;
            return (
              <div
                key={p.name}
                className={`relative flex flex-col rounded-xl p-5 ${pop ? "text-white" : "border border-border bg-surface text-foreground shadow-sm"}`}
                style={pop ? { background: NAVY_GLOSS, boxShadow: "0 18px 36px -14px rgba(15,31,69,.6), inset 0 1px 0 rgba(255,255,255,.2)" } : undefined}
              >
                {pop && (
                  <span className="absolute -top-3 right-4 rounded-full px-3 py-0.5 text-xs font-extrabold text-[#0f1f45]" style={{ background: "linear-gradient(180deg, #f6e08a, #d4af37 55%, #b38b22)" }}>
                    {p.popular === true ? "Most popular" : p.popular}
                  </span>
                )}
                <h3 className="font-bold">{p.name}</h3>
                <div className="mt-2 whitespace-nowrap text-3xl font-extrabold">
                  {p.price}
                  <span className={`ml-1 text-sm font-semibold ${pop ? "text-[#ffb057]" : "text-[#f5820a]"}`}>{p.per}</span>
                </div>
                {p.alt && <p className={`mt-1 text-xs ${pop ? "text-slate-300" : "text-secondary-500"}`}>{p.alt}</p>}
                <ul className="mt-4 space-y-1.5 text-sm">
                  {p.feats.map((f) => (
                    <li key={f}>
                      <span className={pop ? "text-[#e2c158]" : "text-[#f5820a]"}>•</span> {f}
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
        <p className="mt-6 rounded-lg border-l-4 border-[#f5820a] bg-[#fff3e2] px-4 py-3 text-sm text-[#0f1f45]" dangerouslySetInnerHTML={{ __html: i.planNote }} />
      </section>

      <section className="relative overflow-hidden text-center text-white" style={{ background: NAVY_GLOSS }}>
        <div className="pointer-events-none absolute inset-0" style={{ background: SHEEN }} aria-hidden="true" />
        <div className="relative mx-auto max-w-3xl px-6 py-14">
          <h2 className="text-2xl font-extrabold sm:text-3xl">Ready to see it in your business?</h2>
          <p className="mt-2 text-slate-300">Start free, or ask for a demo at your business. We set you up.</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link href={href(i.url)} className="rounded-lg px-6 py-3 font-semibold text-white no-underline" style={{ background: ORANGE_GLOSS }}>
              {i.cta}
            </Link>
            <a href={`/flyers/${i.file}.pdf`} className="rounded-lg border border-white/30 bg-white/10 px-6 py-3 font-semibold text-white no-underline hover:bg-white/20">
              Download the one-page flyer (PDF)
            </a>
          </div>
        </div>
      </section>
    </main>
  );
}
