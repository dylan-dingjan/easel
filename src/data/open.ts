/**
 * Opening and saving a design, with the copy on this device alongside it.
 *
 * Storage is the source of truth. Only when this device still holds work that
 * never arrived (`dirty`) is it merged per element with what is stored.
 */
import type { DesignRecord } from "@/lib/types";
import { mergePages } from "@/lib/collab/merge";
import { getDoc, purge, putDoc, dirtyDocs } from "@/lib/collab/offline-store";
import { saveDesign, readDesign, DesignGoneError } from "./designs";
import { withTimeout } from "./db";

export interface OpenedDesign {
  /** The design. */
  design: DesignRecord;
  /** This device still had unsaved work, which was restored on opening. */
  restored: boolean;
  /** Opened from the local copy because storage could not be reached. */
  offline: boolean;
}

export async function openDesign(id: string): Promise<OpenedDesign | null> {
  const local = await getDoc(id);
  let stored: DesignRecord | null;
  try {
    stored = await withTimeout(readDesign(id), 12_000);
  } catch (error) {
    if (!local) throw error;
    return {
      restored: false,
      offline: true,
      design: {
        id, name: local.name, width: local.width, height: local.height, pages: local.pages,
        thumbnail: null, source: "canvas",
        createdAt: new Date(local.savedAt).toISOString(),
        updatedAt: local.baseUpdatedAt ?? new Date(0).toISOString(),
      },
    };
  }
  if (!stored) { if (local) await purge(id); return null; }
  if (!local?.dirty) return { design: stored, restored: false, offline: false };
  const newer = local.baseUpdatedAt && Date.parse(stored.updatedAt ?? "") > Date.parse(local.baseUpdatedAt);
  return {
    restored: true,
    offline: false,
    design: {
      ...stored, name: local.name, width: local.width, height: local.height,
      pages: newer ? mergePages(local.pages, stored.pages) : local.pages,
    },
  };
}

/**
 * Re-sends work that did not arrive earlier, for example because the tab was
 * closed while offline. Runs when the overview opens.
 */
export async function resendUnsaved(): Promise<number> {
  let count = 0;
  for (const d of await dirtyDocs()) {
    try {
      const a = await saveDesign(d.designId, {
        name: d.name, pages: d.pages, width: d.width, height: d.height, baseUpdatedAt: d.baseUpdatedAt,
      });
      await putDoc({ ...d, pages: a.pages ?? d.pages, baseUpdatedAt: a.updatedAt, dirty: false });
      count += 1;
    } catch (error) {
      if (error instanceof DesignGoneError) await purge(d.designId);
    }
  }
  return count;
}
