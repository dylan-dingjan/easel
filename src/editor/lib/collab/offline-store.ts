// Safety net for unsaved work: the latest state of every open design is also kept
// in IndexedDB, separate from the storage adapter. Without IndexedDB (e.g. some
// private windows) this does nothing.
import type { PageData } from '@/lib/types'

const DB_NAME = 'easel-drafts'
const DB_VERSION = 1
const DOCS = 'docs'

/** persisted working document per design */
export interface OfflineDoc {
  designId: string
  name: string
  width: number
  height: number
  pages: PageData[]
  /** storage `updatedAt` this doc was last known to be based on */
  baseUpdatedAt: string | null
  /** has work that hasn't been saved to storage yet */
  dirty: boolean
  /** walltime of the last local persist (restore arbitration) */
  savedAt: number
}

export const MAX_DOC_PAGES = 200

function openDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') return resolve(null)
    let req: IDBOpenDBRequest
    try {
      req = indexedDB.open(DB_NAME, DB_VERSION)
    } catch {
      return resolve(null)
    }
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(DOCS)) db.createObjectStore(DOCS, { keyPath: 'designId' })
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => resolve(null)
    req.onblocked = () => resolve(null)
  })
}

function tx<T>(store: string, mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest): Promise<T | null> {
  return openDb().then(
    (db) =>
      new Promise<T | null>((resolve) => {
        if (!db) return resolve(null)
        try {
          const t = db.transaction(store, mode)
          const req = run(t.objectStore(store)) as IDBRequest<T>
          req.onsuccess = () => resolve(req.result)
          req.onerror = () => resolve(null)
          t.onabort = () => resolve(null)
        } catch {
          resolve(null)
        }
      }),
  )
}

// ── working document ──────────────────────────────────────────

export async function putDoc(doc: OfflineDoc): Promise<boolean> {
  if (doc.pages.length > MAX_DOC_PAGES) return false
  const r = await tx<unknown>(DOCS, 'readwrite', (s) => s.put(doc))
  return r !== null
}

export async function getDoc(designId: string): Promise<OfflineDoc | null> {
  const r = await tx<OfflineDoc | undefined>(DOCS, 'readonly', (s) => s.get(designId))
  return r ?? null
}

/** Every design with work that storage doesn't have yet. */
export async function dirtyDocs(): Promise<OfflineDoc[]> {
  const all = await tx<OfflineDoc[]>(DOCS, 'readonly', (s) => s.getAll())
  return (all ?? []).filter((d) => d.dirty)
}

export async function purge(designId: string): Promise<void> {
  await tx(DOCS, 'readwrite', (s) => s.delete(designId))
}
