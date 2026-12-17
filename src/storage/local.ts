/**
 * The default storage adapter: everything stays in this browser, in IndexedDB.
 *
 * The JSON tree is split into records by its first two path segments, so that a
 * write to `designs/abc/name` only rewrites the record `designs/abc`. All records
 * are loaded into memory on start-up; reads are then synchronous lookups. Other
 * tabs are kept in sync through a BroadcastChannel.
 *
 * Files are stored as blobs and served by the service worker under `/files/...`,
 * which gives them an ordinary same-origin URL that survives reloads. Where no
 * service worker is available (some private-browsing modes), files fall back to
 * data URLs, which work everywhere but make designs heavier.
 */
import type { StorageAdapter } from "./types";
import { done, FILE_PREFIX, FILES, openDb, TREE } from "./idb";

type Listener = { path: string[]; onValue: (v: unknown) => void };

const split = (path: string) => path.split("/").filter(Boolean);
const recordKey = (segs: string[]) => segs.slice(0, 2).join("/");
const isEmpty = (v: unknown) => v === null || v === undefined || (typeof v === "object" && !Array.isArray(v) && Object.keys(v as object).length === 0);

/** Strips undefined and nulls the way a JSON database does, and detaches the value from the caller. */
function clean(v: unknown): unknown {
  if (v === undefined || v === null) return null;
  if (Array.isArray(v)) return v.map((x) => clean(x));
  if (typeof v === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
      const c = clean(x);
      if (c !== null) out[k] = c;
    }
    return out;
  }
  return v;
}

function setIn(target: Record<string, unknown>, segs: string[], value: unknown): void {
  const [head, ...rest] = segs;
  if (!rest.length) {
    if (value === null) delete target[head];
    else target[head] = value;
    return;
  }
  const child = target[head];
  const next = child && typeof child === "object" && !Array.isArray(child) ? (child as Record<string, unknown>) : {};
  setIn(next, rest, value);
  if (isEmpty(next)) delete target[head];
  else target[head] = next;
}

function getIn(value: unknown, segs: string[]): unknown {
  let v = value;
  for (const s of segs) {
    if (!v || typeof v !== "object") return null;
    v = (v as Record<string, unknown>)[s];
  }
  return v ?? null;
}

/** Two paths overlap when one is a prefix of the other. */
const overlaps = (a: string[], b: string[]) => a.slice(0, Math.min(a.length, b.length)).every((s, i) => s === b[i]);

let lastTime = 0;
let counter = 0;
function chronoKey(): string {
  const now = Date.now();
  counter = now === lastTime ? counter + 1 : 0;
  lastTime = now;
  const rand = Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => (b % 36).toString(36)).join("");
  return `${now.toString(36).padStart(9, "0")}${counter.toString(36).padStart(2, "0")}${rand}`;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

export function createLocalStorage(): StorageAdapter {
  const records = new Map<string, unknown>();
  const listeners = new Set<Listener>();
  const channel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("easel-storage") : null;
  let db: Promise<IDBDatabase> | null = null;
  let loaded: Promise<void> | null = null;

  const getDb = () => (db ??= openDb());

  async function loadAll(): Promise<void> {
    const d = await getDb();
    const tx = d.transaction(TREE, "readonly");
    const store = tx.objectStore(TREE);
    const [keys, values] = await Promise.all([
      new Promise<IDBValidKey[]>((ok, err) => { const r = store.getAllKeys(); r.onsuccess = () => ok(r.result); r.onerror = () => err(r.error); }),
      new Promise<unknown[]>((ok, err) => { const r = store.getAll(); r.onsuccess = () => ok(r.result); r.onerror = () => err(r.error); }),
    ]);
    records.clear();
    keys.forEach((k, i) => records.set(String(k), values[i]));
  }

  const ready = () => (loaded ??= loadAll());

  function readSync(segs: string[]): unknown {
    if (segs.length === 0) return null;
    if (segs.length === 1) {
      const prefix = `${segs[0]}/`;
      const out: Record<string, unknown> = {};
      for (const [k, v] of records) if (k.startsWith(prefix)) out[k.slice(prefix.length)] = v;
      return Object.keys(out).length ? out : null;
    }
    return getIn(records.get(recordKey(segs)) ?? null, segs.slice(2));
  }

  function notify(changed: string[][]): void {
    for (const l of listeners) {
      if (changed.some((c) => overlaps(c, l.path))) l.onValue(structuredClone(readSync(l.path)));
    }
  }

  /** Applies writes in memory and returns the record keys that changed. */
  function apply(values: Record<string, unknown>): Set<string> {
    const touched = new Set<string>();
    for (const [path, raw] of Object.entries(values)) {
      const segs = split(path);
      const value = clean(raw);
      if (segs.length === 0) throw new Error("Cannot write to the root.");
      if (segs.length === 1) {
        const prefix = `${segs[0]}/`;
        for (const k of [...records.keys()]) if (k.startsWith(prefix)) { records.delete(k); touched.add(k); }
        if (value && typeof value === "object") {
          for (const [id, v] of Object.entries(value as Record<string, unknown>)) {
            records.set(`${prefix}${id}`, v);
            touched.add(`${prefix}${id}`);
          }
        }
        continue;
      }
      const key = recordKey(segs);
      touched.add(key);
      if (segs.length === 2) {
        if (value === null) records.delete(key);
        else records.set(key, value);
        continue;
      }
      const current = records.get(key);
      const rec = current && typeof current === "object" && !Array.isArray(current) ? structuredClone(current as Record<string, unknown>) : {};
      setIn(rec, segs.slice(2), value);
      if (isEmpty(rec)) records.delete(key);
      else records.set(key, rec);
    }
    return touched;
  }

  async function persist(keys: Set<string>): Promise<void> {
    const d = await getDb();
    const tx = d.transaction(TREE, "readwrite");
    const store = tx.objectStore(TREE);
    for (const k of keys) {
      const v = records.get(k);
      if (v === undefined) store.delete(k);
      else store.put(v, k);
    }
    await done(tx);
  }

  async function commit(values: Record<string, unknown>): Promise<void> {
    await ready();
    const keys = apply(values);
    await persist(keys);
    const changed = Object.keys(values).map(split);
    notify(changed);
    channel?.postMessage({ keys: [...keys], paths: Object.keys(values) });
  }

  // Another tab wrote something: reload those records and tell our listeners.
  channel?.addEventListener("message", (e: MessageEvent<{ keys: string[]; paths: string[] }>) => {
    void (async () => {
      const d = await getDb();
      const tx = d.transaction(TREE, "readonly");
      const store = tx.objectStore(TREE);
      await Promise.all(e.data.keys.map((k) => new Promise<void>((ok) => {
        const r = store.get(k);
        r.onsuccess = () => { if (r.result === undefined) records.delete(k); else records.set(k, r.result); ok(); };
        r.onerror = () => ok();
      })));
      notify(e.data.paths.map(split));
    })();
  });

  const serviceWorkerReady = () => typeof navigator !== "undefined" && !!navigator.serviceWorker?.controller;

  return {
    ready,
    async read<T>(path: string) {
      await ready();
      return structuredClone(readSync(split(path))) as T | null;
    },
    write: (path, value) => commit({ [path]: value }),
    update: (values) => commit(values),
    remove: (path) => commit({ [path]: null }),
    subscribe<T>(path: string, onValue: (v: T | null) => void, onError?: (e: Error) => void) {
      const l: Listener = { path: split(path), onValue: onValue as (v: unknown) => void };
      listeners.add(l);
      ready().then(
        () => { if (listeners.has(l)) onValue(structuredClone(readSync(l.path)) as T | null); },
        (e) => onError?.(e instanceof Error ? e : new Error(String(e))),
      );
      return () => { listeners.delete(l); };
    },
    newKey: () => chronoKey(),
    async putFile(path, blob, onProgress) {
      if (!serviceWorkerReady()) {
        onProgress?.(1);
        return { url: await blobToDataUrl(blob), path };
      }
      const d = await getDb();
      const tx = d.transaction(FILES, "readwrite");
      tx.objectStore(FILES).put({ blob, type: blob.type || "application/octet-stream" }, path);
      await done(tx);
      onProgress?.(1);
      return { url: `${FILE_PREFIX}${path.split("/").map(encodeURIComponent).join("/")}`, path };
    },
    async deleteFile(path) {
      const d = await getDb();
      const tx = d.transaction(FILES, "readwrite");
      tx.objectStore(FILES).delete(path);
      await done(tx);
    },
  };
}
