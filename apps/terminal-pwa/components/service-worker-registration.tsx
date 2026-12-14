"use client";

import { useEffect } from "react";

/** Registers the hand-written service worker (public/sw.js) - see that file for what it actually caches. */
export function ServiceWorkerRegistration() {
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      // Always check the server for a new service worker, so a fix to it reaches every till on its next start.
      navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).then((reg) => reg.update()).catch((error) => {
        console.error("Service worker registration failed:", error);
      });
    }
  }, []);

  return null;
}
