/**
 * Tells the app when a new version is waiting, and installs it on request.
 * Checks for updates when the tab becomes visible and every five minutes.
 */
import { useCallback, useEffect, useRef, useState } from "react";

const CHECK_INTERVAL = 5 * 60 * 1000;

export interface AppUpdate {
  available: boolean;
  install: () => void;
}

export function useAppUpdate(): AppUpdate {
  const [available, setAvailable] = useState(false);
  const waiting = useRef<ServiceWorker | null>(null);
  const installing = useRef(false);

  useEffect(() => {
    if (!("serviceWorker" in navigator) || import.meta.env.DEV) return;
    let stopped = false;
    const cleanup: Array<() => void> = [];

    const report = (sw: ServiceWorker | null) => {
      if (stopped || !sw) return;
      waiting.current = sw;
      setAvailable(true);
    };

    void navigator.serviceWorker.getRegistration("/").then((reg) => {
      if (!reg || stopped) return;
      if (reg.waiting && navigator.serviceWorker.controller) report(reg.waiting);
      const onFound = () => {
        const next = reg.installing;
        next?.addEventListener("statechange", () => {
          if (next.state === "installed" && navigator.serviceWorker.controller) report(reg.waiting ?? next);
        });
      };
      reg.addEventListener("updatefound", onFound);
      const check = () => { if (document.visibilityState === "visible") void reg.update().catch(() => {}); };
      document.addEventListener("visibilitychange", check);
      const timer = window.setInterval(check, CHECK_INTERVAL);
      cleanup.push(() => {
        reg.removeEventListener("updatefound", onFound);
        document.removeEventListener("visibilitychange", check);
        window.clearInterval(timer);
      });
    });

    // Reload once the new worker has taken over, but only when the user asked for it.
    const onChange = () => { if (installing.current) window.location.reload(); };
    navigator.serviceWorker.addEventListener("controllerchange", onChange);
    cleanup.push(() => navigator.serviceWorker.removeEventListener("controllerchange", onChange));

    return () => { stopped = true; cleanup.forEach((f) => f()); };
  }, []);

  const install = useCallback(() => {
    installing.current = true;
    if (waiting.current) waiting.current.postMessage({ type: "SKIP_WAITING" });
    else window.location.reload();
  }, []);

  return { available, install };
}
