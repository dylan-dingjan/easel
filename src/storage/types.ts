/**
 * The storage contract.
 *
 * Easel keeps all of its data in a JSON tree addressed by slash-separated paths,
 * plus a place for binary files (uploads, fonts). This file is the only thing a
 * backend has to implement. The default, `createLocalStorage()`, keeps
 * everything in the browser's IndexedDB; see docs/storage.md for how to plug in
 * your own (a REST API, Firebase, Supabase, S3, ...).
 *
 * Paths used by the app:
 *
 *   designs/{id}              name, size, folder, trash state: what the overview shows
 *   content/{id}              the pages of a design, compressed (see data/packing.ts)
 *   thumbnails/{id}           a small preview image (data URL)
 *   versions/{id}/{v}         metadata of a saved version
 *   versionContent/{id}/{v}   the pages of that version
 *   templates/{id}            your own templates; templateContent/{id} holds the pages
 *   folders/{id}, brands/{id}, media/{id}, fonts/{id}
 *
 * Semantics follow a realtime-database model: writing `null` deletes, reading a
 * path that holds nothing returns `null`, and `update` applies several writes at
 * once, all or nothing.
 */
export interface StorageAdapter {
  /** Resolves once the adapter can serve reads. Called before the app renders. */
  ready(): Promise<void>;

  /** The value at `path`, or null. */
  read<T>(path: string): Promise<T | null>;

  /** Replaces the value at `path`. `null` deletes it. */
  write(path: string, value: unknown): Promise<void>;

  /** Several writes at once, keyed by path. All or nothing. */
  update(values: Record<string, unknown>): Promise<void>;

  /** Deletes the value at `path`. */
  remove(path: string): Promise<void>;

  /**
   * Calls `onValue` with the current value at `path`, and again after every
   * change at, above or below it. Returns an unsubscribe function.
   */
  subscribe<T>(path: string, onValue: (value: T | null) => void, onError?: (error: Error) => void): () => void;

  /** A new unique, roughly chronological key for a child of `path`. */
  newKey(path: string): string;

  /**
   * Stores a file and returns a URL that `<img>`, `<video>`, `fetch()` and the
   * canvas can load without CORS problems, now and after a reload.
   */
  putFile(path: string, blob: Blob, onProgress?: (fraction: number) => void): Promise<{ url: string; path: string }>;

  /** Deletes a stored file. Optional: adapters may keep files forever. */
  deleteFile?(path: string): Promise<void>;
}
