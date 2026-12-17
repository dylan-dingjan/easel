/**
 * Bringing files in as a design.
 *
 * Meant for moving over from Canva. PowerPoint is the best route there: text,
 * shapes and photos stay editable. A PDF or image becomes a page with a single
 * image on it, exactly as it was but no longer editable.
 */
import { createImageElement, createPage, type PageData } from "@/lib/types";
import { createDesign } from "./designs";
import { uploadMedia } from "./media";

export interface ImportedDesign { name: string; width: number; height: number; pages: PageData[]; skipped: number }
type Progress = (text: string) => void;

const withoutExt = (n: string) => n.replace(/\.[^.]+$/, "").slice(0, 80) || "Imported design";
export const IMPORT_TYPES = ".pptx,.pdf,.svg,image/jpeg,image/png,image/webp,image/gif,image/avif";

/** Large photos get a workable page size; the photo itself keeps all its pixels. */
const MAX_PAGE = 2560;

export function exportImageSize(url: string): Promise<{ w: number; h: number }> {
  return new Promise((resolve, reject) => {
    const i = new Image();
    i.onload = () => resolve({ w: i.naturalWidth || 1000, h: i.naturalHeight || 1000 });
    i.onerror = () => reject(new Error("This image can't be read."));
    i.src = url;
  });
}

async function imagePage(blob: Blob, name: string): Promise<{ w: number; h: number; page: PageData }> {
  const temp = URL.createObjectURL(blob);
  try {
    const m = await exportImageSize(temp);
    const s = Math.min(1, MAX_PAGE / Math.max(m.w, m.h));
    const w = Math.max(40, Math.round(m.w * s)), h = Math.max(40, Math.round(m.h * s));
    const item = await uploadMedia(blob, name, { hidden: true });
    const page = createPage();
    page.elements = [createImageElement(item.url, m.w, m.h, { x: 0, y: 0, width: w, height: h, radius: 0, name })];
    return { w, h, page };
  } finally { URL.revokeObjectURL(temp); }
}

async function readPdf(file: File, notify: Progress): Promise<ImportedDesign> {
  const [pdfjs, worker] = await Promise.all([import("pdfjs-dist"), import("pdfjs-dist/build/pdf.worker.min.mjs?url")]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  const doc = await task.promise;
  const pages: PageData[] = [];
  let size = { w: 0, h: 0 };
  try {
    for (let n = 1; n <= doc.numPages; n += 1) {
      notify(`Page ${n} of ${doc.numPages}`);
      const p = await doc.getPage(n);
      const pt = p.getViewport({ scale: 1 });
      // 96 pixels per inch, as the export writes them; the image itself is sharper.
      const w = Math.round(pt.width / 0.75), h = Math.round(pt.height / 0.75);
      const v = p.getViewport({ scale: Math.min(4, 3000 / Math.max(pt.width, pt.height)) });
      const c = document.createElement("canvas");
      c.width = Math.round(v.width); c.height = Math.round(v.height);
      const ctx = c.getContext("2d");
      if (!ctx) throw new Error("This browser can't draw the PDF.");
      await p.render({ canvas: c, canvasContext: ctx, viewport: v }).promise;
      const blob = await new Promise<Blob | null>((resolve) => c.toBlob(resolve, "image/webp", 0.94));
      if (!blob) throw new Error("This browser can't convert the PDF.");
      const item = await uploadMedia(blob, `${withoutExt(file.name)} ${n}`, { hidden: true });
      const page = createPage();
      page.elements = [createImageElement(item.url, c.width, c.height, { x: 0, y: 0, width: w, height: h, radius: 0, name: `Page ${n}` })];
      if (n === 1) size = { w, h };
      else if (w !== size.w || h !== size.h) { page.width = w; page.height = h; }
      pages.push(page);
    }
  } finally { await task.destroy(); }
  return { name: withoutExt(file.name), width: size.w, height: size.h, pages, skipped: 0 };
}

async function readOne(file: File, notify: Progress): Promise<ImportedDesign> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith(".pptx")) return (await import("./pptx")).readPptx(file, withoutExt(file.name), notify);
  if (lower.endsWith(".pdf") || file.type === "application/pdf") return readPdf(file, notify);
  if (file.type.startsWith("image/")) {
    const { w, h, page } = await imagePage(file, withoutExt(file.name));
    return { name: withoutExt(file.name), width: w, height: h, pages: [page], skipped: 0 };
  }
  throw new Error(`${file.name} isn't a PowerPoint, PDF or image.`);
}

/** A single file becomes a design; several images together become one too, one per page. */
export async function importFiles(files: File[], folder: string | null, notify: Progress): Promise<{ ids: string[]; skipped: number }> {
  const images = files.filter((b) => b.type.startsWith("image/"));
  const ids: string[] = [];
  let skipped = 0;
  const create = async (d: ImportedDesign) => {
    notify("Saving…");
    skipped += d.skipped;
    ids.push(await createDesign({ name: d.name, width: d.width, height: d.height, pages: d.pages, folder }));
  };
  if (images.length > 1) {
    let combined: ImportedDesign | null = null;
    for (const [i, b] of images.entries()) {
      notify(`Image ${i + 1} of ${images.length}`);
      const d = await readOne(b, notify);
      const p = d.pages[0]!;
      if (!combined) combined = d;
      else { if (d.width !== combined.width || d.height !== combined.height) { p.width = d.width; p.height = d.height; } combined.pages.push(p); }
    }
    if (combined) await create(combined);
  }
  for (const b of images.length > 1 ? files.filter((x) => !images.includes(x)) : files) {
    notify(b.name);
    await create(await readOne(b, notify));
  }
  return { ids, skipped };
}
