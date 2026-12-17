# Storage adapters

Easel keeps everything behind one small interface,
[`StorageAdapter`](../src/storage/types.ts). The default implementation,
[`createLocalStorage()`](../src/storage/local.ts), stores your work in the
browser's IndexedDB, so Easel runs without a backend, an account or a database.

If you want designs to live somewhere else (your own API, Firebase, Supabase,
S3, a desktop app's file system), write an adapter and switch to it in
[`src/storage/index.ts`](../src/storage/index.ts). Nothing else in the app needs to
change.

## The data model

Easel stores a JSON tree, addressed by slash-separated paths, plus binary files.

| Path | Contents |
| --- | --- |
| `designs/{id}` | name, size, page count, folder, favorite, trash and retention state. This is what the overview lists. |
| `content/{id}` | the pages of a design, compressed into a string (see `src/data/packing.ts`). |
| `thumbnails/{id}` | a small preview image as a data URL. |
| `versions/{id}/{v}` | metadata of a saved version. |
| `versionContent/{id}/{v}` | the pages of that version. |
| `templates/{id}` and `templateContent/{id}` | templates you saved yourself. |
| `folders/{id}` | folders on the designs page. |
| `brands/{id}` | brand kits: colors, fonts, palettes, logo URLs. |
| `media/{id}` | the media library: one row per upload, pointing at a file. |
| `fonts/{id}` | fonts you uploaded, pointing at a file. |

Files (uploads, fonts, images created by edits) go through `putFile`, which
returns a URL. That URL is stored in designs as-is, so it has to keep working:
`<img>`, `<video>`, `fetch()` and the canvas must be able to load it, and the
canvas must not be tainted (serve files from the same origin, or with CORS
headers).

## The contract

```ts
export interface StorageAdapter {
  ready(): Promise<void>;
  read<T>(path: string): Promise<T | null>;
  write(path: string, value: unknown): Promise<void>;          // null deletes
  update(values: Record<string, unknown>): Promise<void>;      // several paths, all or nothing
  remove(path: string): Promise<void>;
  subscribe<T>(path: string, onValue: (value: T | null) => void, onError?: (e: Error) => void): () => void;
  newKey(path: string): string;
  putFile(path: string, blob: Blob, onProgress?: (fraction: number) => void): Promise<{ url: string; path: string }>;
  deleteFile?(path: string): Promise<void>;
}
```

Semantics follow a realtime-database model:

- Reading a path returns the value at that path, including everything below it.
  Reading `designs` returns an object keyed by design id.
- Writing `null` (or `undefined`) deletes. Empty objects disappear.
- Writing below a path merges into what is there: writing
  `designs/abc/name` changes only the name.
- `subscribe` calls back immediately with the current value, and again after
  every change at, above or below the path.
- `newKey` returns a unique id. Ids that sort roughly in creation order are
  nice but not required.

## Example: a REST backend

A minimal adapter for a server that exposes the tree as JSON and accepts file
uploads:

```ts
// src/storage/rest.ts
import type { StorageAdapter } from "./types";

export function createRestStorage(base: string): StorageAdapter {
  const listeners = new Set<{ path: string; cb: (v: unknown) => void }>();
  const refresh = (changed: string[]) => {
    for (const l of listeners) {
      if (changed.some((p) => p.startsWith(l.path) || l.path.startsWith(p))) {
        void fetch(`${base}/tree/${l.path}`).then((r) => r.json()).then(l.cb);
      }
    }
  };

  return {
    ready: async () => {},
    read: async (path) => (await fetch(`${base}/tree/${path}`)).json(),
    write: async (path, value) => {
      await fetch(`${base}/tree/${path}`, { method: "PUT", body: JSON.stringify(value) });
      refresh([path]);
    },
    update: async (values) => {
      await fetch(`${base}/tree`, { method: "PATCH", body: JSON.stringify(values) });
      refresh(Object.keys(values));
    },
    remove: async (path) => {
      await fetch(`${base}/tree/${path}`, { method: "DELETE" });
      refresh([path]);
    },
    subscribe(path, cb) {
      const l = { path, cb: cb as (v: unknown) => void };
      listeners.add(l);
      void fetch(`${base}/tree/${path}`).then((r) => r.json()).then(cb);
      return () => listeners.delete(l);
    },
    newKey: () => crypto.randomUUID(),
    async putFile(path, blob) {
      const res = await fetch(`${base}/files/${path}`, { method: "PUT", body: blob });
      const { url } = await res.json();
      return { url, path };
    },
  };
}
```

```ts
// src/storage/index.ts
import { createRestStorage } from "./rest";
export const storage = createRestStorage("/api");
```

This example only refreshes subscriptions in the current tab. For several users
or devices, push changes to the browser (WebSockets, server-sent events, or a
realtime database's own listeners) and call the subscribers when they arrive.

## Things to keep in mind

- **Authentication.** Easel has no login screen of its own. Put your backend
  behind whatever you already use (a reverse proxy with SSO, cookies, tokens
  added in the adapter), or add a gate component around the router in
  `src/router.tsx`.
- **Unsaved work.** The editor also keeps a draft of every open design in
  IndexedDB (`src/editor/lib/collab/offline-store.ts`). If a save fails, the
  draft is merged back the next time the design opens, and the overview retries
  sending it. A slow or offline backend therefore does not lose work.
- **Cleanup.** `src/data/cleanup.ts` runs at start-up and permanently deletes
  items that have been in the trash for 14 days. A shared backend may prefer to
  do that on the server and drop the call from `src/main.tsx`.
- **The service worker.** The local adapter serves files from `/files/...`
  through `public/sw.js`. If your adapter returns normal URLs, that route simply
  goes unused.
