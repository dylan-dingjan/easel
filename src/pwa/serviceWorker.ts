/**
 * Registers the service worker and waits until it controls the page.
 *
 * The local storage adapter serves uploads from /files/... through the worker,
 * so the app renders only once that route is live. If service workers are not
 * available, the app still works; uploads then fall back to data URLs.
 */
export async function startServiceWorker(timeoutMs = 4000): Promise<ServiceWorkerRegistration | null> {
  if (!("serviceWorker" in navigator)) return null;
  try {
    const url = import.meta.env.DEV ? "/sw.js?mode=dev" : "/sw.js";
    const reg = await navigator.serviceWorker.register(url, { scope: "/", updateViaCache: "none" });
    if (navigator.serviceWorker.controller) return reg;
    await Promise.race([
      new Promise<void>((resolve) => {
        navigator.serviceWorker.addEventListener("controllerchange", () => resolve(), { once: true });
        // After a hard reload the page starts uncontrolled; ask the active worker to claim it.
        void navigator.serviceWorker.ready.then((r) => r.active?.postMessage({ type: "CLAIM" }));
      }),
      new Promise<void>((resolve) => setTimeout(resolve, timeoutMs)),
    ]);
    return reg;
  } catch (error) {
    console.warn("Service worker unavailable; uploads will be embedded as data URLs.", error);
    return null;
  }
}
