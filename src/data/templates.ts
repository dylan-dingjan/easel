/** Custom templates: a design you keep as a starting point. */
import type { PageData } from "@/lib/types";
import { readPath, withTimeout, newKey, writeMany } from "./db";
import { emptyPhotoSlots } from "./quick";
import { packPages, unpackPages } from "./packing";
import { moveEmbeddedImages } from "./media";

export interface TemplateRow {
  name: string;
  category: string;
  accent: string;
  width: number;
  height: number;
  pageCount: number;
  createdAt: number;
}
export interface CustomTemplate {
  id: string; name: string; category: string; accent: string; width: number; height: number; pages: PageData[];
}

export async function customTemplates(): Promise<CustomTemplate[]> {
  const rows = (await readPath<Record<string, TemplateRow>>("templates")) ?? {};
  const all = await Promise.all(
    Object.entries(rows).sort(([, a], [, b]) => b.createdAt - a.createdAt).map(async ([id, r]) => {
      const packed = await readPath<string>(`templateContent/${id}`);
      if (!packed) return null;
      return {
        id, name: r.name, category: r.category, accent: r.accent,
        width: r.width, height: r.height, pages: await unpackPages<PageData[]>(packed),
      };
    }),
  );
  return all.filter((s): s is CustomTemplate => s !== null);
}

/**
 * With `id` an existing template is updated, otherwise a new one is added.
 *
 * `emptyPhotos` leaves an empty frame where each photo was. That is
 * usually what you want, and the photos themselves are not kept alive by the template.
 */
export async function saveCustomTemplate(s: Omit<CustomTemplate, "id"> & { id?: string | null; emptyPhotos?: boolean }): Promise<string> {
  const id = s.id ?? newKey("templates");
  const pages = await moveEmbeddedImages(s.emptyPhotos ? emptyPhotoSlots(s.pages) : s.pages);
  await withTimeout(writeMany({
    [`templates/${id}`]: {
      name: s.name.slice(0, 80), category: s.category, accent: s.accent, width: s.width, height: s.height,
      pageCount: pages.length, createdAt: Date.now(),
    } satisfies TemplateRow,
    [`templateContent/${id}`]: await packPages(pages),
  }));
  return id;
}

export const deleteTemplate = (id: string) =>
  writeMany({ [`templates/${id}`]: null, [`templateContent/${id}`]: null });
