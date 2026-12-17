/**
 * Thin helpers over the storage adapter (see src/storage). All data access in
 * src/data goes through here, so the backend can be swapped in one place.
 */
import { storage } from "../storage";

export const readPath = <T,>(p: string) => storage.read<T>(p);
export const watchPath = <T,>(p: string, cb: (v: T | null) => void, onError?: (e: Error) => void) =>
  storage.subscribe<T>(p, cb, onError);
export const writePath = (p: string, value: unknown) => storage.write(p, value);
/** Several paths at once, all or nothing. */
export const writeMany = (values: Record<string, unknown>) => storage.update(values);
export const removePath = (p: string) => storage.remove(p);
export const newKey = (p: string): string => storage.newKey(p);

/**
 * Puts an upper bound on a storage call, so that a backend that never answers
 * does not leave the editor stuck on "Saving…". The local copy in IndexedDB
 * (editor/lib/collab/offline-store.ts) keeps the work until the next save.
 */
export function withTimeout<T>(work: Promise<T>, ms = 20_000): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("Storage is not responding.")), ms);
    work.then(
      (v) => { clearTimeout(t); resolve(v); },
      (e) => { clearTimeout(t); reject(e); },
    );
  });
}
