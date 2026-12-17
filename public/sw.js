/**
 * Easel service worker.
 *
 * 1. Serves files stored by the local storage adapter under /files/..., straight
 *    from IndexedDB. That gives uploads a normal same-origin URL that works in
 *    <img>, <video>, fetch() and the canvas, and survives reloads.
 * 2. In production builds, makes the app work offline: navigations go to the
 *    network first, hashed assets come from the cache first, and fonts from
 *    Fontsource are cached across versions. A new version waits until the user
 *    clicks "Update" (see src/pwa/useAppUpdate.ts).
 *
 * Registered as /sw.js?mode=dev by the dev server, where only (1) is active.
 */

importScripts("/build-id.js");

const DEV = new URL(self.location.href).searchParams.get("mode") === "dev";
const APP_NAME = "easel";
const BUILD_ID = self.__BUILD_ID__ || "dev";
const CACHE_NAME = `${APP_NAME}-cache-${BUILD_ID}`;
/** Deliberately not starting with `${APP_NAME}-cache-`: `activate` cleans those up. */
const FONT_CACHE = `${APP_NAME}-fonts-v1`;
const FONT_MAX = 400;

/* ------------------------------------------------------------ stored files */

// Keep in sync with src/storage/idb.ts.
const DB_NAME = "easel";
const DB_VERSION = 1;
const FILES = "files";
const FILE_PREFIX = "/files/";

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("tree")) db.createObjectStore("tree");
      if (!db.objectStoreNames.contains(FILES)) db.createObjectStore(FILES);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function readFile(path) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const req = db.transaction(FILES, "readonly").objectStore(FILES).get(path);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

async function serveFile(request, url) {
  const path = url.pathname.slice(FILE_PREFIX.length).split("/").map(decodeURIComponent).join("/");
  const entry = await readFile(path);
  if (!entry) return new Response("Not found", { status: 404 });
  const blob = entry.blob;
  const type = entry.type || blob.type || "application/octet-stream";
  const headers = { "Content-Type": type, "Accept-Ranges": "bytes", "Cache-Control": "no-cache" };

  // Video and audio elements ask for byte ranges; Safari will not play without them.
  const range = request.headers.get("range");
  const match = range && /bytes=(\d*)-(\d*)/.exec(range);
  if (match) {
    const size = blob.size;
    let start = match[1] ? Number(match[1]) : 0;
    let end = match[2] ? Number(match[2]) : size - 1;
    if (!match[1] && match[2]) { start = Math.max(0, size - Number(match[2])); end = size - 1; }
    if (start >= size || start > end) {
      return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
    }
    end = Math.min(end, size - 1);
    return new Response(blob.slice(start, end + 1, type), {
      status: 206,
      headers: { ...headers, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(end - start + 1) },
    });
  }
  return new Response(blob, { status: 200, headers: { ...headers, "Content-Length": String(blob.size) } });
}

/* ------------------------------------------------------------------- fonts */

const isFont = (url) => url.hostname === "cdn.jsdelivr.net" && url.pathname.startsWith("/fontsource/");

async function fromFontCache(req) {
  const cache = await caches.open(FONT_CACHE);
  const hit = await cache.match(req.url);
  if (hit) return hit;
  // Always fetch with CORS: an opaque response would taint the canvas and block exports.
  const fresh = await fetch(req.url, { mode: "cors", credentials: "omit" });
  if (fresh.ok && fresh.status === 200) {
    await cache.put(req.url, fresh.clone());
    const keys = await cache.keys();
    if (keys.length > FONT_MAX) await Promise.all(keys.slice(0, keys.length - FONT_MAX).map((k) => cache.delete(k)));
  }
  return fresh;
}

/* --------------------------------------------------------------- lifecycle */

const SHELL = ["/", "/index.html", "/manifest.json"];

self.addEventListener("install", (event) => {
  if (DEV) {
    self.skipWaiting();
    return;
  }
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      await Promise.allSettled(
        SHELL.map(async (path) => {
          const resp = await fetch(`${path}?v=${encodeURIComponent(BUILD_ID)}`, { cache: "no-store" });
          if (resp.ok && !resp.redirected) await cache.put(path, resp.clone());
        }),
      );
      // The very first install takes over immediately. Updates wait for the user,
      // so the app never changes version underneath someone who is editing.
      if (!self.registration.active) self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k.startsWith(`${APP_NAME}-cache-`) && k !== CACHE_NAME).map((k) => caches.delete(k)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  const data = event.data;
  if (!data) return;
  if (data.type === "SKIP_WAITING") self.skipWaiting();
  // A hard reload leaves the page uncontrolled; it asks to be claimed again.
  if (data.type === "CLAIM") event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  if (url.origin === self.location.origin && url.pathname.startsWith(FILE_PREFIX)) {
    event.respondWith(serveFile(req, url));
    return;
  }
  if (DEV) return;

  if (isFont(url)) {
    if (req.headers.has("range")) return;
    event.respondWith(fromFontCache(req));
    return;
  }
  if (url.origin !== self.location.origin) return;

  // The worker and its version always come fresh from the server; otherwise the
  // app could never see its own update.
  if (url.pathname === "/sw.js" || url.pathname === "/build-id.js" || url.searchParams.has("check")) {
    event.respondWith(fetch(req, { cache: "no-store" }));
    return;
  }

  if (req.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          const fresh = await fetch(req);
          if (fresh.ok && !fresh.redirected) (await caches.open(CACHE_NAME)).put("/index.html", fresh.clone());
          return fresh;
        } catch {
          const cache = await caches.open(CACHE_NAME);
          return (await cache.match("/index.html", { ignoreSearch: true })) || (await cache.match("/", { ignoreSearch: true })) || Response.error();
        }
      })(),
    );
    return;
  }

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      const hit = await cache.match(req);
      if (hit) return hit;
      try {
        const fresh = await fetch(req);
        if (fresh.ok && !fresh.redirected && fresh.type !== "opaqueredirect") cache.put(req, fresh.clone());
        return fresh;
      } catch {
        return Response.error();
      }
    })(),
  );
});
