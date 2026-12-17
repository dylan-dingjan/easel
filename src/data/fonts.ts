/** Self-uploaded fonts. The files are stored under `fonts/`. */
import { readPath, withTimeout, newKey, writePath, removePath } from "./db";
import { storeFile } from "./media";

export interface StoredFont { id: string; family: string; url: string; format: string }

const ALLOWED = ["ttf", "otf", "woff", "woff2"];

export async function customFonts(): Promise<StoredFont[]> {
  const rows = await readPath<Record<string, Omit<StoredFont, "id">>>("fonts");
  return Object.entries(rows ?? {}).map(([id, r]) => ({ ...r, id }));
}

export async function uploadFont(file: File): Promise<StoredFont> {
  const format = (file.name.split(".").pop() ?? "").toLowerCase();
  if (!ALLOWED.includes(format)) throw new Error("Choose a ttf, otf, woff or woff2 file.");
  if (file.size > 8 * 1024 * 1024) throw new Error("This font is too large. The maximum is 8 MB.");
  const family = file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim().slice(0, 60) || "Custom font";
  // Load it first: a broken file must not end up in the list.
  await new FontFace(family, await file.arrayBuffer()).load().catch(() => {
    throw new Error("This file isn't a readable font.");
  });
  const id = newKey("fonts");
  const blob = new Blob([file], { type: `font/${format}` });
  const { url } = await storeFile(blob, "fonts", `${id}.${format}`);
  await withTimeout(writePath(`fonts/${id}`, { family, url, format }));
  return { id, family, url, format };
}

export const deleteFont = (id: string) => removePath(`fonts/${id}`);
