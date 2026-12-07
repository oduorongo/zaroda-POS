"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

interface InstallEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISSED_KEY = "zaroda-install-dismissed";
const SEEN_KEY = "zaroda-market-seen";
const BRAND = { navy: "#0f1f45", gold: "#d4af37", orange: "#f5820a" };

const read = (k: string) => {
  try {
    return window.localStorage.getItem(k);
  } catch {
    return null;
  }
};
const write = (k: string) => {
  try {
    window.localStorage.setItem(k, "1");
  } catch {
    /* private window */
  }
};

/** What to tap when the browser gives no install event: iPhone Safari, in-app browsers (WhatsApp, Facebook) and the rest. */
function steps(ua: string) {
  if (/FBAN|FBAV|Instagram|Line\/|WhatsApp/i.test(ua)) return 'Tap ⋮ or ⋯ and choose "Open in Chrome" (iPhone: "Open in Safari"), then install from there.';
  if (/iphone|ipad|ipod/i.test(ua)) return 'Tap the Share button, then "Add to Home Screen".';
  return 'Open the browser menu (⋮) and tap "Install app" or "Add to Home screen".';
}

/** Pages where the shopper is in the middle of something (paying, ordering at a table, a portal): no sheet over them. */
const busy = (path: string) => /^\/(rider|tenant|tenders)|\/(checkout|table|reserve)(\/|$)/.test(path);

/**
 * First visit (or ?app=1): a sheet asking the shopper to get the Marketplace app. After that, a small install bar while the browser
 * offers one. Never shown inside the installed app, and gone for good after "Not now" on the bar.
 */
export default function InstallPrompt() {
  const path = usePathname() ?? "/";
  const [event, setEvent] = useState<InstallEvent | null>(null);
  const [mode, setMode] = useState<"sheet" | "bar" | null>(null);
  const [ua, setUa] = useState("");

  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone;
    if (standalone) return;
    setUa(navigator.userAgent);
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    // ?app=1 (BIZZ's "Get the app") asks again even after a first visit
    const firstVisit = !read(SEEN_KEY) || new URLSearchParams(window.location.search).has("app");
    const dismissed = !!read(DISMISSED_KEY);
    let timer: ReturnType<typeof setTimeout> | undefined;
    if (firstVisit) timer = setTimeout(() => setMode("sheet"), 1500);
    else if (!dismissed && ios) setMode("bar");

    const onPrompt = (e: Event) => {
      e.preventDefault();
      setEvent(e as InstallEvent);
      if (!firstVisit && !dismissed) setMode("bar");
    };
    const onInstalled = () => {
      write(SEEN_KEY);
      setMode(null);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (!mode || busy(path)) return null;

  const install = async () => {
    if (!event) return;
    await event.prompt();
    await event.userChoice.catch(() => null);
    setEvent(null);
    write(SEEN_KEY);
    setMode(null);
  };

  if (mode === "sheet") {
    const close = () => {
      write(SEEN_KEY);
      setMode(null);
    };
    return (
      <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/50 p-3 sm:items-center print:hidden" role="dialog" aria-modal="true" aria-labelledby="get-app-title">
        <div className="w-full max-w-md overflow-hidden rounded-2xl bg-surface text-foreground shadow-2xl">
          <div className="flex items-center gap-3 border-b-[3px] px-5 py-4 text-white" style={{ background: BRAND.navy, borderColor: BRAND.orange }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icon-192.png" alt="" className="h-12 w-12 rounded-xl" />
            <div>
              <p id="get-app-title" className="text-lg font-bold">Get the Zaroda Marketplace app</p>
              <p className="text-xs" style={{ color: BRAND.gold }}>Free · no app store needed</p>
            </div>
          </div>
          <ul className="space-y-2 px-5 py-4 text-sm">
            <li>🛒 Shops, hotels and houses near you, one tap from your home screen</li>
            <li>📲 Pay with M-Pesa and follow your order and delivery</li>
            <li>🛵 Collect in store or have it delivered by a rider</li>
          </ul>
          <div className="space-y-2 px-5 pb-5">
            {event ? (
              <button type="button" onClick={install} className="w-full rounded-xl py-3 text-base font-semibold text-white" style={{ background: BRAND.orange }}>
                Download the app
              </button>
            ) : (
              <p className="rounded-xl border-2 p-3 text-sm" style={{ borderColor: BRAND.orange }}>
                <span className="font-semibold">To download: </span>
                {steps(ua)}
              </p>
            )}
            <button type="button" onClick={close} className="w-full py-2 text-sm text-secondary-500 hover:text-foreground">
              Continue in the browser
            </button>
          </div>
        </div>
      </div>
    );
  }

  const dismiss = () => {
    write(DISMISSED_KEY);
    setMode(null);
  };

  return (
    <div className="mx-auto mb-3 flex max-w-6xl items-center justify-between gap-3 rounded-lg border border-border bg-surface px-4 py-3 text-sm">
      <span className="text-foreground">{event ? "Put Zaroda Marketplace on your home screen." : steps(ua)}</span>
      <span className="flex shrink-0 items-center gap-3">
        {event && (
          <button type="button" onClick={install} className="rounded-md bg-primary-600 px-3 py-1.5 font-semibold text-white hover:bg-primary-700">
            Install
          </button>
        )}
        <button type="button" onClick={dismiss} className="text-secondary-500 hover:text-foreground" aria-label="Dismiss">
          Not now
        </button>
      </span>
    </div>
  );
}
