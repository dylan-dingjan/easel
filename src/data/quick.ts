/**
 * The logic behind the quick post screen: putting photos and text into a template.
 *
 * A template has no special input fields. Every frame (and every standalone image that
 * isn't a logo) is a photo slot, and every text can be filled in. That way a custom
 * template works right away, without any setup.
 */
import { createFrameElement, type AnyElement, type FrameElement, type PageData, type TextElement } from "@/lib/types";

export interface QuickPhoto { id: string; src: string; blob: Blob; w: number; h: number }
export interface PhotoCrop { focusX: number; focusY: number; zoom: number }
export interface QuickTextField { key: string; label: string; initial: string; multiline: boolean }
export const CENTERED_CROP: PhotoCrop = { focusX: 0.5, focusY: 0.5, zoom: 1 };
/** More stories at once is hard to manage on a phone and uses too much memory. */
export const MAX_QUICK_PAGES = 10;

/** Key in `QuickState.texts` for text that applies to every page. */
export const ALL_PAGES = "all";

const isLogo = (e: AnyElement) => e.type === "image" && (e.name === "Logo");
export const isPhotoSlot = (e: AnyElement): boolean => e.type === "frame" || (e.type === "image" && !isLogo(e));

/** A standalone image becomes a frame of the same size, so any other photo fits it neatly. */
function asFrame(e: AnyElement): FrameElement {
  if (e.type === "frame") return e;
  return createFrameElement("rect", {
    id: e.id, x: e.x, y: e.y, width: e.width, height: e.height, rotation: e.rotation, opacity: e.opacity,
    name: "Photo", fill: "#3A3945", radius: e.type === "image" ? e.radius : 0,
  });
}

/** Turns the photos in a design into empty frames, for use as a template. */
export function emptyPhotoSlots(pages: PageData[]): PageData[] {
  return pages.map((p) => ({
    ...p,
    elements: p.elements.map((e) => (isPhotoSlot(e) ? { ...asFrame(e), src: "", naturalWidth: 0, naturalHeight: 0, ...CENTERED_CROP } : e)),
  }));
}

export const photoSlotCount = (p: PageData) => p.elements.filter(isPhotoSlot).length;

function mapTexts(elements: AnyElement[], fn: (t: TextElement, key: string) => AnyElement, counter: Record<string, number> = {}): AnyElement[] {
  return elements.map((e) => {
    if (e.type === "group") return { ...e, children: mapTexts(e.children, fn, counter) };
    if (e.type !== "text") return e;
    // Keyed by name and order, so your text carries over when you switch templates.
    const kind = e.name?.trim() || "Text";
    counter[kind] = (counter[kind] ?? 0) + 1;
    return fn(e, `${kind}${counter[kind]}`);
  });
}

export function quickTextFields(p: PageData): QuickTextField[] {
  const out: QuickTextField[] = [];
  mapTexts(p.elements, (t, key) => {
    out.push({ key, label: key.replace(/1$/, "").replace(/(\d+)$/, " $1"), initial: t.text, multiline: t.text.includes("\n") || t.text.length > 45 });
    return t;
  });
  return out;
}

export interface QuickState {
  base: PageData;
  photos: QuickPhoto[];
  /** Per page index; `ALL_PAGES` applies to every page that has nothing of its own. */
  texts: Record<string, Record<string, string>>;
  crops: Record<string, PhotoCrop>;
}

export const countPages = (base: PageData, photos: number) =>
  Math.min(MAX_QUICK_PAGES, Math.max(1, Math.ceil(photos / Math.max(1, photoSlotCount(base)))));

export function buildQuickPages({ base, photos, texts, crops }: QuickState): PageData[] {
  const perPage = photoSlotCount(base);
  return Array.from({ length: perPage ? countPages(base, photos.length) : 1 }, (_, i) => {
    let slot = i * perPage;
    const withPhotos = base.elements.map((e) => {
      if (!isPhotoSlot(e)) return e;
      const photo = photos[slot++];
      const frame = { ...asFrame(e), src: "", naturalWidth: 0, naturalHeight: 0 };
      return photo ? { ...frame, src: photo.src, naturalWidth: photo.w, naturalHeight: photo.h, ...(crops[`${photo.id}:${e.id}`] ?? CENTERED_CROP) } : frame;
    });
    const elements = mapTexts(withPhotos, (t, key) => {
      const text = texts[i]?.[key] ?? texts[ALL_PAGES]?.[key];
      // autoFit: longer text shrinks to fit instead of running over the edge.
      return text === undefined ? t : { ...t, text, spans: undefined, autoFit: true, visible: text.trim() !== "" };
    });
    return { ...base, id: `${base.id}_${i}`, elements };
  });
}

/** Which photo belongs to this slot on this page. */
export function photoOf(base: PageData, photos: QuickPhoto[], page: number, slotId: string): QuickPhoto | undefined {
  const slots = base.elements.filter(isPhotoSlot);
  const i = slots.findIndex((e) => e.id === slotId);
  return i < 0 ? undefined : photos[page * slots.length + i];
}
