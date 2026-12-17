/**
 * Local housekeeping, run once at start-up:
 *
 *  - designs whose keep-until date has passed move to the trash;
 *  - designs and uploads that have been in the trash for TRASH_DAYS days
 *    are deleted for good.
 *
 * A hosted backend may prefer to do this on the server instead.
 */
import { storage } from "../storage";
import { DAY_MS, TRASH_DAYS } from "./retention";
import { deletePermanently, type DesignRow } from "./designs";
import type { MediaRow } from "./media";

export async function cleanUp(): Promise<void> {
  const now = Date.now();
  const cutoff = now - TRASH_DAYS * DAY_MS;

  const designs = (await storage.read<Record<string, DesignRow>>("designs")) ?? {};
  for (const [id, o] of Object.entries(designs)) {
    if (o.trashedAt && o.trashedAt < cutoff) await deletePermanently(id);
    else if (!o.trashedAt && typeof o.keepUntil === "number" && o.keepUntil < now) await storage.write(`designs/${id}/trashedAt`, now);
  }

  const media = (await storage.read<Record<string, MediaRow>>("media")) ?? {};
  for (const [id, m] of Object.entries(media)) {
    if (!m.trashedAt || m.trashedAt >= cutoff) continue;
    await storage.remove(`media/${id}`);
    await storage.deleteFile?.(m.path).catch(() => {});
  }
}
