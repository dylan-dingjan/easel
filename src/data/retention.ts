/**
 * How long things are kept. The cleanup itself runs at start-up, see cleanup.ts.
 */
export const DAY_MS = 86_400_000;
export const TRASH_DAYS = 14;

/**
 * `"forever"` or the moment it moves to the trash.
 * Empty is the default, which also means forever.
 */
export type Retention = "forever" | number | null | undefined;

/** Designs are kept forever unless you set a date. */
export function keepUntil(retention: Retention, _from: number): number | null {
  return typeof retention === "number" ? retention : null;
}

/** Whole days until a moment, never negative. */
export const daysUntil = (at: number) => Math.max(0, Math.ceil((at - Date.now()) / DAY_MS));
const inDays = (n: number) => (n === 0 ? "today" : n === 1 ? "in 1 day" : `in ${n} days`);

const short = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short" });
const withYear = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", year: "numeric" });
export function formatDate(at: number): string {
  const d = new Date(at);
  return (d.getFullYear() === new Date().getFullYear() ? short : withYear).format(d);
}

export interface RetentionLabel { text: string; soon: boolean }

/** The line under a card. `soon` highlights it when it happens within a week. */
export function retentionLabel(r: { keepUntil?: Retention; trashedAt?: number | null }, from: number): RetentionLabel {
  if (r.trashedAt) {
    const n = daysUntil(r.trashedAt + TRASH_DAYS * DAY_MS);
    return { text: `Deleted for good ${inDays(n)}`, soon: n <= 3 };
  }
  const until = keepUntil(r.keepUntil, from);
  if (until === null) return { text: "Kept forever", soon: false };
  const n = daysUntil(until);
  if (n <= 7) return { text: `Moves to trash ${inDays(n)}`, soon: true };
  return { text: `Kept until ${formatDate(until)}`, soon: false };
}
