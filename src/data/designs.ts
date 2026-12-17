/** Designs, folders and versions. All storage access goes through db.ts. */
import type { DesignRecord, PageData } from "@/lib/types";
import { mergePages } from "@/lib/collab/merge";
import { readPath, withTimeout, newKey, writePath, writeMany, watchPath } from "./db";
import { packPages, unpackPages } from "./packing";
import { moveEmbeddedImages } from "./media";
import type { Retention } from "./retention";

export interface DesignRow {
  name: string;
  width: number;
  height: number;
  pageCount: number;
  createdAt: number;
  updatedAt: number;
  folder?: string | null;
  favorite?: boolean | null;
  /** When it was moved to the trash. */
  trashedAt?: number | null;
  /** How long it is kept. Empty means forever. */
  keepUntil?: Retention;
  /** The custom template this design edits. */
  templateId?: string | null;
}
export type DesignSummary = DesignRow & { id: string };

export interface FolderRow { name: string; createdAt: number }

/* ----------------------------------------------------------------- overview */

export const watchDesigns = (cb: (list: DesignSummary[]) => void, onError?: (e: Error) => void) =>
  watchPath<Record<string, DesignRow>>("designs", (v) => {
    cb(Object.entries(v ?? {}).map(([id, r]) => ({ ...r, id })).sort((a, b) => b.updatedAt - a.updatedAt));
  }, onError);

export const watchFolders = (cb: (list: Array<FolderRow & { id: string }>) => void) =>
  watchPath<Record<string, FolderRow>>("folders", (v) => {
    cb(Object.entries(v ?? {}).map(([id, r]) => ({ ...r, id })).sort((a, b) => a.name.localeCompare(b.name)));
  });

const thumbnails = new Map<string, string | null>();
/** The thumbnail, cached by last-modified time so an old one never sticks around. */
export async function thumbnailOf(id: string, modified: number): Promise<string | null> {
  const key = `${id}@${modified}`;
  if (!thumbnails.has(key)) thumbnails.set(key, await readPath<string>(`thumbnails/${id}`));
  return thumbnails.get(key) ?? null;
}

/* ------------------------------------------------------------------- design */

export interface NewDesign {
  name: string;
  width: number;
  height: number;
  pages?: PageData[];
  folder?: string | null;
  thumbnail?: string | null;
  templateId?: string | null;
}

export function emptyPage(color = "#FFFFFF"): PageData {
  return {
    id: `page_${crypto.randomUUID().slice(0, 8)}`,
    background: { type: "solid", color },
    elements: [],
  } as PageData;
}

export async function createDesign(n: NewDesign): Promise<string> {
  const id = newKey("designs");
  const now = Date.now();
  const pages = await moveEmbeddedImages(n.pages?.length ? n.pages : [emptyPage()]);
  const row: DesignRow = {
    name: n.name.slice(0, 80) || "Untitled design",
    width: n.width,
    height: n.height,
    pageCount: pages.length,
    createdAt: now,
    updatedAt: now,
    ...(n.folder ? { folder: n.folder } : {}),
    ...(n.templateId ? { templateId: n.templateId } : {}),
  };
  await withTimeout(writeMany({
    [`designs/${id}`]: row,
    [`content/${id}`]: await packPages(pages),
    ...(n.thumbnail ? { [`thumbnails/${id}`]: n.thumbnail } : {}),
  }));
  return id;
}

export async function readDesign(id: string): Promise<DesignRecord | null> {
  const [row, content] = await Promise.all([readPath<DesignRow>(`designs/${id}`), readPath<string>(`content/${id}`)]);
  if (!row || !content) return null;
  return {
    id,
    name: row.name,
    width: row.width,
    height: row.height,
    pages: await unpackPages<PageData[]>(content),
    thumbnail: null,
    source: "canvas",
    createdAt: new Date(row.createdAt).toISOString(),
    updatedAt: new Date(row.updatedAt).toISOString(),
  };
}

export interface SaveResult {
  updatedAt: string;
  /** Set when another device saved in the meantime and the pages were merged. */
  pages?: PageData[];
}

/** After this much time, autosave creates a version by itself. */
const VERSION_INTERVAL = 10 * 60 * 1000;
const lastVersion = new Map<string, number>();

export async function saveDesign(
  id: string,
  d: { name: string; pages: PageData[]; width: number; height: number; baseUpdatedAt: string | null; thumbnail?: string | null },
): Promise<SaveResult> {
  return withTimeout((async () => {
    let pages = await moveEmbeddedImages(d.pages);
    let merged = false;
    const base = d.baseUpdatedAt ? Date.parse(d.baseUpdatedAt) : 0;
    const old = await readPath<DesignRow>(`designs/${id}`);
    if (!old) throw new DesignGoneError();
    const storedAt = old.updatedAt;
    if (base && storedAt > base) {
      // Open on phone and laptop at the same time: merge per element instead of
      // overwriting whole pages. The editor stamps every change for this.
      const other = await readPath<string>(`content/${id}`);
      if (other) {
        pages = mergePages(pages, await unpackPages<PageData[]>(other));
        merged = true;
      }
    }
    const now = Math.max(Date.now(), storedAt + 1);
    // A failed version must never block the save itself.
    await autoVersion(id, old, now).catch((e) => console.warn("Automatic version failed", e));
    await writeMany({
      [`designs/${id}/name`]: d.name.slice(0, 80) || "Untitled design",
      [`designs/${id}/width`]: d.width,
      [`designs/${id}/height`]: d.height,
      [`designs/${id}/pageCount`]: pages.length,
      [`designs/${id}/updatedAt`]: now,
      // If you're still working on it, you want to keep it, even if it had expired meanwhile.
      ...(old.trashedAt ? { [`designs/${id}/trashedAt`]: null } : {}),
      ...(typeof old.keepUntil === "number" && old.keepUntil <= now ? { [`designs/${id}/keepUntil`]: null } : {}),
      [`content/${id}`]: await packPages(pages),
      ...(d.thumbnail ? { [`thumbnails/${id}`]: d.thumbnail } : {}),
    });
    return { updatedAt: new Date(now).toISOString(), ...(merged ? { pages } : {}) };
  })());
}

/** Thrown when a design no longer exists in storage. */
export class DesignGoneError extends Error {
  constructor() { super("This design no longer exists."); this.name = "DesignGoneError"; }
}

/**
 * Records the state from before this change. The clock runs from the last stored
 * version, not from opening the design: otherwise someone who works in five-minute
 * bursts would never get a version.
 */
async function autoVersion(id: string, old: DesignRow, now: number): Promise<void> {
  if (!lastVersion.has(id)) lastVersion.set(id, (await versionsOf(id))[0]?.at ?? old.createdAt);
  if (now - (lastVersion.get(id) ?? 0) <= VERSION_INTERVAL) return;
  const content = await readPath<string>(`content/${id}`);
  if (!content) return;
  await createVersion(id, {
    label: "Autosaved", name: old.name, width: old.width, height: old.height,
    pages: await unpackPages<PageData[]>(content), auto: true,
  });
}

export const renameDesign = (id: string, name: string) =>
  writePath(`designs/${id}/name`, name.slice(0, 80));
export const setFavorite = (id: string, on: boolean) => writePath(`designs/${id}/favorite`, on || null);
export const setFolder = (id: string, folder: string | null) => writePath(`designs/${id}/folder`, folder);
export const moveToTrash = (id: string) => writePath(`designs/${id}/trashedAt`, Date.now());
/**
 * Restoring clears an expired keep-until date; otherwise the start-up cleanup
 * would move the design straight back to the trash.
 */
export const restoreFromTrash = (o: DesignSummary) =>
  writeMany({
    [`designs/${o.id}/trashedAt`]: null,
    [`designs/${o.id}/updatedAt`]: Date.now(),
    ...(typeof o.keepUntil === "number" && o.keepUntil < Date.now() ? { [`designs/${o.id}/keepUntil`]: null } : {}),
  });
export const setRetention = (id: string, b: Retention) => writePath(`designs/${id}/keepUntil`, b ?? null);
export const readDesignRow = (id: string) => readPath<DesignRow>(`designs/${id}`);

export async function duplicateDesign(o: DesignSummary): Promise<string> {
  const [d, b] = await Promise.all([readDesign(o.id), readPath<string>(`thumbnails/${o.id}`)]);
  if (!d) throw new DesignGoneError();
  return createDesign({
    name: `${o.name.slice(0, 72)} (copy)`, width: d.width, height: d.height,
    pages: d.pages, folder: o.folder ?? null, thumbnail: b,
  });
}

export const deletePermanently = (id: string) =>
  writeMany({
    [`designs/${id}`]: null, [`content/${id}`]: null, [`thumbnails/${id}`]: null,
    [`versions/${id}`]: null, [`versionContent/${id}`]: null,
  });

/* ------------------------------------------------------------------ folders */

export async function createFolder(name: string): Promise<string> {
  const id = newKey("folders");
  await writePath(`folders/${id}`, { name: name.slice(0, 60), createdAt: Date.now() } satisfies FolderRow);
  return id;
}
export const renameFolder = (id: string, name: string) => writePath(`folders/${id}/name`, name.slice(0, 60));
/** The designs inside are kept; they show up loose in the overview afterwards. */
export const deleteFolder = (id: string, designs: DesignSummary[]) =>
  writeMany({
    [`folders/${id}`]: null,
    ...Object.fromEntries(designs.filter((o) => o.folder === id).map((o) => [`designs/${o.id}/folder`, null])),
  });

/* ----------------------------------------------------------------- versions */

export interface VersionRow {
  label: string;
  at: number;
  name: string;
  width: number;
  height: number;
  pageCount: number;
  auto?: boolean;
}

// Every version is a full copy of the design, so keep the number bounded.
const MAX_AUTO = 15;
const MAX_NAMED = 30;

export async function versionsOf(designId: string): Promise<Array<VersionRow & { id: string }>> {
  const v = await readPath<Record<string, VersionRow>>(`versions/${designId}`);
  return Object.entries(v ?? {}).map(([id, r]) => ({ ...r, id })).sort((a, b) => b.at - a.at);
}

export async function createVersion(
  designId: string,
  v: { label: string; name: string; width: number; height: number; pages: PageData[]; auto?: boolean },
): Promise<string> {
  const id = newKey(`versions/${designId}`);
  const pages = await moveEmbeddedImages(v.pages);
  const row: VersionRow = {
    label: v.label.slice(0, 60), at: Date.now(), name: v.name, width: v.width, height: v.height,
    pageCount: pages.length, ...(v.auto ? { auto: true } : {}),
  };
  const existing = await versionsOf(designId);
  lastVersion.set(designId, row.at);
  // Named and automatic versions each have their own limit: autosave must never
  // push out a version you named yourself.
  const excess = [
    ...existing.filter((b) => b.auto).slice(MAX_AUTO - 1),
    ...existing.filter((b) => !b.auto).slice(MAX_NAMED - 1),
  ];
  await withTimeout(writeMany({
    [`versions/${designId}/${id}`]: row,
    [`versionContent/${designId}/${id}`]: await packPages(pages),
    ...Object.fromEntries(excess.flatMap((b) => [
      [`versions/${designId}/${b.id}`, null], [`versionContent/${designId}/${b.id}`, null],
    ])),
  }));
  return id;
}

export async function readVersionContent(designId: string, id: string): Promise<PageData[]> {
  const packed = await readPath<string>(`versionContent/${designId}/${id}`);
  if (!packed) throw new Error("This version's content is missing.");
  return unpackPages<PageData[]>(packed);
}

export async function removeVersion(designId: string, id: string): Promise<void> {
  await writeMany({ [`versions/${designId}/${id}`]: null, [`versionContent/${designId}/${id}`]: null });
}

