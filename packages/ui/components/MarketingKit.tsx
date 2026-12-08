"use client";

import { useEffect, useState } from "react";

interface KitItem {
  kind: "flyer" | "sticker" | "status";
  title: string;
  image: string;
  pdf?: string;
}
interface Kit {
  all: string;
  items: KitItem[];
}

const GROUPS: { kind: KitItem["kind"]; title: string; hint: string }[] = [
  { kind: "status", title: "WhatsApp status", hint: "Post these three in order: question, answer, how to start." },
  { kind: "flyer", title: "One-page flyers", hint: "Show the owner the flyer for their trade. Share the picture on WhatsApp, or the PDF to print." },
  { kind: "sticker", title: "Door sticker", hint: "A sample. Each shop prints its own, with its own QR code, from Settings > Online shop > Poster." },
];

async function share(url: string, name: string, title: string) {
  try {
    const blob = await fetch(url).then((r) => (r.ok ? r.blob() : Promise.reject()));
    const file = new File([blob], name, { type: blob.type });
    if (navigator.canShare?.({ files: [file] })) return await navigator.share({ files: [file], title });
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") return;
  }
  if (navigator.share) return navigator.share({ title, url }).catch(() => undefined);
  window.open(url, "_blank");
}

/** The flyers, WhatsApp status pictures and door sticker, served from `base` (the back office's /marketing-kit). */
export function MarketingKit({ base }: { base: string }) {
  const [kit, setKit] = useState<Kit | null>(null);
  const [failed, setFailed] = useState(false);
  const at = (f: string) => `${base}/${f}`;

  useEffect(() => {
    fetch(at("kit.json"), { cache: "no-cache" })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setKit)
      .catch(() => setFailed(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base]);

  if (failed) return <p className="text-sm text-error-600">The flyers could not be loaded. Refresh to try again.</p>;
  if (!kit) return <p className="text-sm text-secondary-500">Loading...</p>;

  const btn = "rounded-md px-3 py-1.5 text-xs font-semibold no-underline";
  return (
    <div className="space-y-8">
      <a href={at(kit.all)} target="_blank" rel="noreferrer" className={`${btn} inline-block bg-[#f5820a] text-white`}>
        Download all flyers in one PDF
      </a>
      {GROUPS.map((g) => {
        const items = kit.items.filter((i) => i.kind === g.kind);
        if (!items.length) return null;
        return (
          <section key={g.kind} className="space-y-3">
            <div>
              <h2 className="text-lg font-semibold">{g.title}</h2>
              <p className="text-sm text-secondary-500">{g.hint}</p>
            </div>
            <div className={`grid gap-4 ${g.kind === "status" ? "grid-cols-3" : "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4"}`}>
              {items.map((i) => (
                <figure key={i.image} className="flex flex-col overflow-hidden rounded-lg border border-border bg-surface">
                  <a href={at(i.image)} target="_blank" rel="noreferrer" className="block bg-white">
                    <img src={at(i.image)} alt={i.title} loading="lazy" className="block w-full" />
                  </a>
                  <figcaption className="flex flex-1 flex-col gap-2 p-2">
                    <span className="text-sm font-semibold leading-tight">{i.title}</span>
                    <span className="mt-auto flex flex-wrap gap-1.5">
                      <button type="button" onClick={() => share(at(i.image), i.image, i.title)} className={`${btn} cursor-pointer border-0 bg-[#0f1f45] text-white`}>
                        Share
                      </button>
                      <a href={at(i.image)} download className={`${btn} border border-border text-foreground`}>
                        Save
                      </a>
                      {i.pdf && (
                        <a href={at(i.pdf)} target="_blank" rel="noreferrer" className={`${btn} border border-border text-foreground`}>
                          PDF
                        </a>
                      )}
                    </span>
                  </figcaption>
                </figure>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
