"use client";

import { useEffect, useState } from "react";

interface InstallPrompt extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}
type Win = Window & { __teamInstall?: InstallPrompt | null };

const DISMISSED_KEY = "zaroda-team-install-dismissed";
const DISMISS_DAYS = 7;
const TEAM_APP_KEY = "zaroda-team-app";
/** Set once the Team app has been installed or opened as an app on this device; every Team install offer then stays hidden. */
const INSTALLED_KEY = "zaroda-team-installed";
/** Set by app/apps/layout.tsx in the ZARODA BIZZ app's window, which always opens on /apps. */
const BIZZ_APP_KEY = "zaroda-bizz-app";

/**
 * Captures the browser's install offer as soon as the page starts (it often fires before React is ready, and is lost if only a
 * component listens for it) and registers the Team app's service worker. Rendered by app/team/layout.tsx.
 */
export const TEAM_INSTALL_CAPTURE = `
window.__teamInstall = null;
window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); window.__teamInstall = e; window.dispatchEvent(new Event('team-install-ready')); });
window.addEventListener('appinstalled', function () { window.__teamInstall = null; try { localStorage.setItem('${INSTALLED_KEY}', '1'); } catch (e) {} });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/team-sw.js', { scope: '/team' }).catch(function () {});
`;

function useTeamInstall() {
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);
  const [installed, setInstalled] = useState(true);
  const [ios, setIos] = useState(false);

  const [inOtherApp, setInOtherApp] = useState(false);

  useEffect(() => {
    const w = window as Win;
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    // An app window here is the Team app unless it is the ZARODA BIZZ app's window. The URL tag alone is lost when the phone
    // reopens the app where it was left, and apps installed before start_url had ?app=team never carry it.
    let teamApp = standalone;
    let known = false;
    try {
      if (new URLSearchParams(window.location.search).get("app") === "team") window.sessionStorage.setItem(TEAM_APP_KEY, "1");
      teamApp = standalone && (window.sessionStorage.getItem(TEAM_APP_KEY) === "1" || window.sessionStorage.getItem(BIZZ_APP_KEY) !== "1");
      if (teamApp) window.localStorage.setItem(INSTALLED_KEY, "1");
      known = window.localStorage.getItem(INSTALLED_KEY) === "1";
    } catch {
      /* private window */
    }
    setInstalled(teamApp || known);
    setInOtherApp(standalone && !teamApp && !known);
    setIos(/iphone|ipad|ipod/i.test(navigator.userAgent));
    setPrompt(w.__teamInstall ?? null);
    const onReady = () => setPrompt(w.__teamInstall ?? null);
    const onInstalled = () => setInstalled(true);
    window.addEventListener("team-install-ready", onReady);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("team-install-ready", onReady);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  /** Opens the browser's own install box; false when the browser has not offered one (then show the steps). */
  async function install(): Promise<boolean> {
    if (!prompt) return false;
    await prompt.prompt();
    const { outcome } = await prompt.userChoice.catch(() => ({ outcome: "dismissed" as const }));
    (window as Win).__teamInstall = null;
    setPrompt(null);
    if (outcome === "accepted") setInstalled(true);
    return true;
  }

  return { prompt, installed, ios, install, inOtherApp };
}

/** This team page in Chrome itself (Android), out of the ZARODA BIZZ app's window, where it can be installed. */
const chromeLink = () => `intent://${window.location.host}/team/login#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(`${window.location.origin}/team/login`)};end`;

function Steps({ ios, inOtherApp }: { ios: boolean; inOtherApp: boolean }) {
  if (inOtherApp)
    return (
      <div className="space-y-2 text-sm text-secondary-600">
        <p>You are inside the ZARODA BIZZ app, which cannot install another app. Open the team page in your browser and install it from there.</p>
        {!ios && (
          <a href={chromeLink()} className="inline-block rounded-md px-3 py-1.5 font-semibold text-white no-underline" style={{ background: "#f5820a" }}>
            Open in Chrome
          </a>
        )}
        {ios && (
          <p>
            Open <b>Safari</b>, go to <b>{typeof window === "undefined" ? "" : window.location.host}/team</b>, tap <b>Share</b>, then <b>Add to Home Screen</b>.
          </p>
        )}
      </div>
    );
  return ios ? (
    <p className="text-sm text-secondary-600">
      On iPhone: in <b>Safari</b> tap <b>Share</b> (the square with an arrow), or in <b>Chrome</b> tap <b>Share</b> at the top right; then <b>Add to Home Screen</b>, then <b>Add</b>.
    </p>
  ) : (
    <div className="space-y-1 text-sm text-secondary-600">
      <p>
        <b>Android Chrome:</b> tap the menu <b>⋮</b> at the top right, then <b>Add to Home screen</b> (or <b>Install app</b>), then <b>Install</b>.
      </p>
      <p>
        <b>Computer Chrome:</b> menu <b>⋮</b>, then <b>Cast, save and share</b>, then <b>Install page as app</b>.
      </p>
      <p>Not in the menu? Make sure this page is open in Chrome itself, not inside another app (WhatsApp, Facebook or the ZARODA BIZZ app).</p>
    </div>
  );
}

/** "Get the ZARODA Team app": installs straight away where the browser allows it, otherwise shows the steps. There until installed. */
export function TeamInstall({ compact = false }: { compact?: boolean }) {
  const { installed, ios, install, inOtherApp } = useTeamInstall();
  const [steps, setSteps] = useState(false);
  if (installed) return null;

  return (
    <div className={compact ? "space-y-2" : "space-y-2 rounded-lg border border-border bg-surface p-4"}>
      <div className="flex flex-wrap items-center gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/team-icon-192.png" alt="" className="h-10 w-10 rounded-lg" />
        <div className="min-w-0 flex-1 text-sm">
          <p className="font-semibold">Get the ZARODA Team app</p>
          <p className="text-secondary-500">Its own icon on your phone, opens straight to your team.</p>
        </div>
        <button
          type="button"
          onClick={async () => {
            if (inOtherApp || !(await install())) setSteps((v) => !v);
          }}
          className="rounded-md px-4 py-2 text-sm font-semibold text-white"
          style={{ background: "#f5820a" }}
        >
          Install
        </button>
      </div>
      {steps && <Steps ios={ios} inOtherApp={inOtherApp} />}
    </div>
  );
}

/** The pop-up offer at the bottom of every team page, like the main app's. "Not now" hides it for a week. */
export function TeamInstallBar() {
  const { prompt, installed, ios, install, inOtherApp } = useTeamInstall();
  const [hidden, setHidden] = useState(true);
  const [steps, setSteps] = useState(false);

  useEffect(() => {
    try {
      const at = Number(window.localStorage.getItem(DISMISSED_KEY) || 0);
      setHidden(Date.now() - at < DISMISS_DAYS * 86_400_000);
    } catch {
      setHidden(false);
    }
  }, []);

  if (installed || hidden || (!prompt && !ios && !inOtherApp)) return null;
  const dismiss = () => {
    try {
      window.localStorage.setItem(DISMISSED_KEY, String(Date.now()));
    } catch {
      /* private window */
    }
    setHidden(true);
  };

  return (
    <div className="fixed inset-x-3 bottom-14 z-[60] mx-auto max-w-md rounded-xl border-2 bg-surface px-4 py-3 text-sm shadow-lg print:hidden" style={{ borderColor: "#d4af37" }}>
      <div className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-3 text-foreground">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/team-icon-192.png" alt="" className="h-9 w-9 rounded-lg" />
          <span>Install the ZARODA Team app: your team, shops and earnings one tap from your home screen.</span>
        </span>
        <span className="flex shrink-0 flex-col items-end gap-1">
          <button
            type="button"
            onClick={async () => {
              if (inOtherApp || !(await install())) setSteps((v) => !v);
            }}
            className="rounded-md px-3 py-1.5 font-semibold text-white"
            style={{ background: "#f5820a" }}
          >
            Install
          </button>
          <button type="button" onClick={dismiss} className="text-xs text-secondary-500 hover:text-foreground">
            Not now
          </button>
        </span>
      </div>
      {steps && (
        <div className="mt-2">
          <Steps ios={ios} inOtherApp={inOtherApp} />
        </div>
      )}
    </div>
  );
}

/** "Install app" in the team ribbon, on every page until the app is installed. */
export function TeamInstallLink() {
  const { installed, ios, install, inOtherApp } = useTeamInstall();
  const [open, setOpen] = useState(false);
  if (installed) return null;
  return (
    <>
      <button
        type="button"
        onClick={async () => {
          if (inOtherApp || !(await install())) setOpen(true);
        }}
        className="rounded-md px-2 py-1 text-sm font-semibold"
        style={{ color: "#d4af37" }}
      >
        Install app
      </button>
      {open && (
        <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/40 p-3 sm:items-center" onClick={() => setOpen(false)}>
          <div className="w-full max-w-md space-y-3 rounded-xl bg-surface p-4 text-foreground" onClick={(e) => e.stopPropagation()}>
            <p className="font-semibold">Install the ZARODA Team app</p>
            <Steps ios={ios} inOtherApp={inOtherApp} />
            <button type="button" onClick={() => setOpen(false)} className="text-sm text-secondary-500">
              Close
            </button>
          </div>
        </div>
      )}
    </>
  );
}
