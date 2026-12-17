/**
 * The IndexedDB layout shared by the page (storage/local.ts) and the service
 * worker (public/sw.js). Keep the two in sync when changing names or versions.
 */
export const DB_NAME = "easel";
export const DB_VERSION = 1;
/** JSON records, keyed by the first two path segments ("designs/abc"). */
export const TREE = "tree";
/** Binary files, keyed by their path ("media/abc.jpg"). Value: { blob, type }. */
export const FILES = "files";
/** URL prefix under which the service worker serves stored files. */
export const FILE_PREFIX = "/files/";

export function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(TREE)) db.createObjectStore(TREE);
      if (!db.objectStoreNames.contains(FILES)) db.createObjectStore(FILES);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Could not open IndexedDB."));
    req.onblocked = () => reject(new Error("IndexedDB is blocked by another tab. Close other Easel tabs and reload."));
  });
}

export function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("IndexedDB transaction failed."));
    tx.onabort = () => reject(tx.error ?? new Error("IndexedDB transaction aborted."));
  });
}
