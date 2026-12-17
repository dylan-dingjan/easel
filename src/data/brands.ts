/**
 * Brand kits. The default kit is built into the app, so it is always there and
 * cannot be broken by accident; your own kits live in storage.
 *
 * Self-hosting for one brand? Put its logo files in `public/brand/`, list them
 * in BUILTIN_LOGOS and adjust DEFAULT_BRAND in editor/lib/types.ts. They then
 * show up in every editor without anyone having to upload them.
 */
import { DEFAULT_BRAND, type BrandKit } from "@/lib/types";
import { readPath, newKey, writePath, removePath } from "./db";

/** `builtIn` marks the built-in kit, which cannot be edited or deleted. */
export interface SavedBrandKit extends BrandKit { id: string; name: string; logos: string[]; builtIn?: boolean }

/** `name` is the label; `background` is the background it is meant for. */
export interface BrandLogo { name: string; src: string; w: number; h: number; background: "light" | "dark" }

/**
 * Logos of the built-in kit, with the background they are meant for. Example:
 *   { name: "Horizontal, white", src: "/brand/logo-white.svg", w: 1200, h: 300, background: "dark" }
 */
export const BUILTIN_LOGOS: BrandLogo[] = [];

export const DEFAULT_KIT: SavedBrandKit = { ...DEFAULT_BRAND, logos: [], id: "default", name: "Default", builtIn: true };

type BrandRow = Omit<SavedBrandKit, "id" | "builtIn">;

export async function allBrandKits(): Promise<SavedBrandKit[]> {
  const rows = (await readPath<Record<string, Partial<BrandRow>>>("brands")) ?? {};
  // Storage may drop empty lists; restore them here.
  const own = Object.entries(rows).map(([id, r]) => ({
    ...DEFAULT_BRAND, palettes: [], ...r, logos: r.logos ?? [], colors: r.colors ?? [], name: r.name ?? "Untitled", id,
  }));
  return [DEFAULT_KIT, ...own.sort((a, b) => a.name.localeCompare(b.name))];
}

export async function saveBrandKit(m: Omit<SavedBrandKit, "id"> & { id?: string }): Promise<string> {
  const id = m.id ?? newKey("brands");
  await writePath(`brands/${id}`, {
    name: m.name.slice(0, 60), colors: m.colors, headingFont: m.headingFont, bodyFont: m.bodyFont,
    palettes: m.palettes ?? [], logos: m.logos ?? [],
  } satisfies BrandRow);
  return id;
}

export const deleteBrandKit = (id: string) => removePath(`brands/${id}`);
