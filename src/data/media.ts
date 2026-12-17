/**
 * The media library: your own uploads, for use in designs.
 *
 * A design stores the file's URL as returned by the storage adapter. Removing a
 * file from the library only hides it, so designs that still use it keep working.
 */
import { storage } from "../storage";
import { readPath, withTimeout, newKey, writePath, writeMany, watchPath } from "./db";
import type { Retention } from "./retention";

export interface MediaRow {
  url: string;
  path: string;
  mime: string;
  name: string;
  size: number;
  createdAt: number;
  hash?: string;
  width?: number;
  height?: number;
  hidden?: boolean;
  /** Last time it was placed in a design. */
  lastUsed?: number;
  keepUntil?: Retention;
  trashedAt?: number | null;
}
export type MediaItem = MediaRow & { id: string };

/** Enough for a short video. */
export const MAX_BYTES = 200 * 1024 * 1024;

const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif",
  "image/svg+xml": "svg", "image/avif": "avif", "video/mp4": "mp4", "video/webm": "webm",
  "video/quicktime": "mov", "audio/mpeg": "mp3", "audio/wav": "wav", "audio/mp4": "m4a", "audio/webm": "weba",
};

async function hashOf(blob: Blob): Promise<string> {
  const h = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
  return Array.from(new Uint8Array(h), (b) => b.toString(16).padStart(2, "0")).join("");
}

let cache: Record<string, MediaRow> | null = null;
export async function allMedia(): Promise<Record<string, MediaRow>> {
  cache ??= (await readPath<Record<string, MediaRow>>("media")) ?? {};
  return cache;
}

export async function mediaLibrary(): Promise<MediaItem[]> {
  const rows = await allMedia();
  return Object.entries(rows)
    .filter(([, r]) => !r.hidden && !r.trashedAt)
    .map(([id, r]) => ({ ...r, id }))
    .sort((a, b) => b.createdAt - a.createdAt);
}

/** Uploads that are in the trash. */
export async function trashedMedia(): Promise<MediaItem[]> {
  return Object.entries(await allMedia()).filter(([, r]) => r.trashedAt && !r.hidden).map(([id, r]) => ({ ...r, id }));
}

/** Marks a file as used again, which also takes it out of the trash. */
export async function touchMedia(id: string): Promise<void> {
  const row = (await allMedia())[id];
  // Once a day is enough; otherwise every click in the media library would be a write.
  if (!row || (!row.trashedAt && Date.now() - (row.lastUsed ?? row.createdAt) < 86_400_000)) return;
  row.lastUsed = Date.now();
  row.trashedAt = null;
  await writeMany({ [`media/${id}/lastUsed`]: row.lastUsed, [`media/${id}/trashedAt`]: null });
}

export async function setMediaRetention(id: string, retention: Retention): Promise<void> {
  await writePath(`media/${id}/keepUntil`, retention ?? null);
  const row = (await allMedia())[id];
  if (row) row.keepUntil = retention;
}

/**
 * Camera files are tens of megabytes, while a story is 1080 px wide. Large photos are
 * downscaled before upload: that saves storage, bandwidth and waiting on mobile data.
 * 5000 px is still enough for an A3 poster. PNG is left alone, since it may be transparent.
 */
export async function downscaleImage(file: Blob, maxSide = 5000, minBytes = 3 * 1024 * 1024): Promise<Blob> {
  if (!/^image\/(jpeg|webp|avif|heic|heif)$/.test(file.type) || file.size < minBytes) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const s = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * s);
    canvas.height = Math.round(bitmap.height * s);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const out = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
    return out && out.size < file.size ? out : file;
  } catch {
    return file;
  }
}

/** Stores bytes under `folder/` and returns their permanent URL. */
export async function storeFile(
  blob: Blob,
  folder: string,
  name: string,
  onProgress?: (fraction: number) => void,
): Promise<{ url: string; path: string }> {
  const { url, path } = await storage.putFile(`${folder}/${name}`, blob, onProgress);
  return { url, path };
}

/**
 * Uploads a file, or returns the existing one if the same content is already
 * stored. `hidden` is for images that belong to a design but not in
 * the media library, such as the result of an edit. `onProgress` reports
 * upload progress as a fraction.
 */
export async function uploadMedia(
  original: Blob,
  name: string,
  options: { hidden?: boolean; onProgress?: (fraction: number) => void } = {},
): Promise<MediaItem> {
  const file = await downscaleImage(original);
  if (file.size > MAX_BYTES) throw new Error("This file is too large. The maximum is 200 MB.");
  const rows = await allMedia();
  const hash = await hashOf(file);
  const existing = Object.entries(rows).find(([, r]) => r.hash === hash);
  if (existing) {
    const [id, row] = existing;
    if (row.hidden && !options.hidden) {
      row.hidden = false;
      await writePath(`media/${id}/hidden`, null);
    }
    await touchMedia(id);
    options.onProgress?.(1);
    return { ...row, id };
  }
  const id = newKey("media");
  const ext = EXTENSIONS[file.type] ?? (/\.([a-z0-9]{2,5})$/i.exec(name)?.[1]?.toLowerCase() ?? "bin");
  const { url, path } = await storeFile(file, "media", `${id}.${ext}`, options.onProgress);
  const row: MediaRow = {
    url, path, hash,
    mime: file.type || "application/octet-stream",
    name: name.slice(0, 200) || "File",
    size: file.size,
    createdAt: Date.now(),
    ...(options.hidden ? { hidden: true } : {}),
  };
  await withTimeout(writePath(`media/${id}`, row));
  rows[id] = row;
  return { ...row, id };
}

export async function renameMedia(id: string, name: string): Promise<void> {
  await writePath(`media/${id}/name`, name.slice(0, 200));
  const row = (await allMedia())[id];
  if (row) row.name = name;
}

export async function hideMedia(id: string): Promise<void> {
  await writePath(`media/${id}/hidden`, true);
  const row = (await allMedia())[id];
  if (row) row.hidden = true;
}

/* ------------------------------------------------ moving out embedded images */

const moved = new Map<string, string>();

/**
 * Replaces embedded images (`data:image/...`) with an uploaded file.
 *
 * The editor embeds images after an edit: cropping, background removal,
 * upscaling. Stored as-is, every autosave would carry megabytes and every
 * version would count them again. Small images (icons, QR codes) stay embedded.
 * If an upload fails the image stays embedded: better a heavy design than a lost
 * photo.
 */
export async function moveEmbeddedImages<T>(value: T): Promise<T> {
  const found = new Set<string>();
  const find = (v: unknown): void => {
    if (typeof v === "string") {
      if (v.length > 60_000 && v.startsWith("data:image/")) found.add(v);
    } else if (Array.isArray(v)) v.forEach(find);
    else if (v && typeof v === "object") Object.values(v).forEach(find);
  };
  find(value);
  if (!found.size) return value;

  for (const data of found) {
    if (moved.has(data)) continue;
    try {
      const blob = await (await fetch(data)).blob();
      moved.set(data, (await uploadMedia(blob, "Edited image", { hidden: true })).url);
    } catch (error) {
      console.warn("Image stays embedded", error);
    }
  }
  const replace = (v: unknown): unknown => {
    if (typeof v === "string") return moved.get(v) ?? v;
    if (Array.isArray(v)) return v.map(replace);
    if (v && typeof v === "object") {
      return Object.fromEntries(Object.entries(v).map(([k, w]) => [k, replace(w)]));
    }
    return v;
  };
  return replace(value) as T;
}

/** Keeps the media library in sync when files are uploaded elsewhere. */
export const watchMedia = (cb: () => void) =>
  watchPath<Record<string, MediaRow>>("media", (v) => { cache = v ?? {}; cb(); });
