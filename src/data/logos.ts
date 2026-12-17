/** A built-in logo (SVG) as a standalone file, in any format and size. */
import { PdfWriter } from "@/lib/pdf/pdf-writer";
import { download } from "@/lib/deliver";
import type { BrandLogo } from "./brands";

export type LogoFormat = "svg" | "png" | "jpg" | "webp" | "pdf";
export const LOGO_WIDTHS = [512, 1024, 2048, 4096];

async function draw(l: BrandLogo, width: number, fill: string | null): Promise<HTMLCanvasElement> {
  const svg = await (await fetch(l.src)).text();
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    const i = new Image();
    i.src = url;
    await i.decode();
    const c = document.createElement("canvas");
    c.width = width; c.height = Math.round((width * l.h) / l.w);
    const ctx = c.getContext("2d");
    if (!ctx) throw new Error("This browser can't draw the logo.");
    if (fill) { ctx.fillStyle = fill; ctx.fillRect(0, 0, c.width, c.height); }
    ctx.drawImage(i, 0, 0, c.width, c.height);
    return c;
  } finally { URL.revokeObjectURL(url); }
}

const renderToBlob = (c: HTMLCanvasElement, type: string) => new Promise<Blob>((resolve, reject) =>
  c.toBlob((b) => (b && b.type === type ? resolve(b) : reject(new Error("This browser can't create this file type."))), type, 0.95));

export async function downloadLogo(l: BrandLogo, format: LogoFormat, width: number): Promise<void> {
  const name = l.src.split("/").pop()!.replace(".svg", "");
  if (format === "svg") return download(await (await fetch(l.src)).blob(), `${name}.svg`);
  // JPG and PDF have no transparency here: use the background the logo is meant for.
  const background = l.background === "dark" ? "#0F0E13" : "#FFFFFF";
  if (format !== "pdf") {
    const c = await draw(l, width, format === "jpg" ? background : null);
    return download(await renderToBlob(c, format === "jpg" ? "image/jpeg" : `image/${format}`), `${name}-${width}.${format}`);
  }
  const c = await draw(l, 4096, background);
  const jpg = new Uint8Array(await (await renderToBlob(c, "image/jpeg")).arrayBuffer());
  const pdf = new PdfWriter(), b = 595, h = (b * c.height) / c.width;
  const image = pdf.addStreamObject(`/Type /XObject /Subtype /Image /Width ${c.width} /Height ${c.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode`, jpg);
  const content = pdf.addStreamObject("", `q ${b} 0 0 ${h.toFixed(2)} 0 0 cm /L Do Q`);
  const tree = pdf.reserveObject();
  const page = pdf.addObject(`<< /Type /Page /Parent ${pdf.ref(tree)} /MediaBox [0 0 ${b} ${h.toFixed(2)}] /Resources << /XObject << /L ${pdf.ref(image)} >> >> /Contents ${pdf.ref(content)} >>`);
  pdf.defineObject(tree, `<< /Type /Pages /Kids [${pdf.ref(page)}] /Count 1 >>`);
  const cat = pdf.addObject(`<< /Type /Catalog /Pages ${pdf.ref(tree)} >>`), info = pdf.addObject("<< /Producer (Easel) >>");
  download(new Blob([pdf.finalize(cat, info) as BlobPart], { type: "application/pdf" }), `${name}.pdf`);
}
