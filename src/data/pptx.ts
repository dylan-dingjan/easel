/**
 * Reads PowerPoint files, especially the way Canva exports them: everything is a shape
 * with its own path, and photos are shapes with an image fill. Text, shapes, lines,
 * photos and notes become separate elements. What can't be converted (charts, video)
 * is counted, so the screen can report it honestly.
 */
import { createImageElement, createLineElement, createPage, createShapeElement, createTextElement, type AnyElement, type GradientFill, type PageData, type TextElement } from "@/lib/types";
import { FONTS } from "@/lib/fonts/catalog";
import { uploadMedia } from "./media";
import type { ImportedDesign } from "./import";

const EMU = 9525; // EMU per pixel at 96 dpi

/* ---------------------------------------------------------------------- zip */

const MAX_UNPACKED = 300 * 1024 * 1024;

async function openZip(buf: ArrayBuffer): Promise<(name: string) => Promise<Uint8Array | null>> {
  const b = new Uint8Array(buf), v = new DataView(buf);
  let end = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65_557); i -= 1) if (v.getUint32(i, true) === 0x06054b50) { end = i; break; }
  if (end < 0) throw new Error("This PowerPoint file is damaged.");
  const items = new Map<string, { method: number; size: number; offset: number; unpacked: number }>();
  let p = v.getUint32(end + 16, true);
  for (let n = v.getUint16(end + 10, true); n > 0 && p + 46 <= b.length; n -= 1) {
    const l = v.getUint16(p + 28, true);
    items.set(new TextDecoder().decode(b.subarray(p + 46, p + 46 + l)), {
      method: v.getUint16(p + 10, true), size: v.getUint32(p + 20, true), unpacked: v.getUint32(p + 24, true), offset: v.getUint32(p + 42, true),
    });
    p += 46 + l + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  let total = 0;
  return async (name) => {
    const i = items.get(name);
    if (!i) return null;
    total += i.unpacked;
    if (total > MAX_UNPACKED) throw new Error("This presentation is too large to import.");
    const start = i.offset + 30 + v.getUint16(i.offset + 26, true) + v.getUint16(i.offset + 28, true);
    const raw = b.slice(start, start + i.size);
    if (i.method === 0) return raw;
    if (i.method !== 8) throw new Error("This PowerPoint file uses an unknown compression method.");
    return new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer());
  };
}

/* ---------------------------------------------------------------------- xml */

const child = (e: Element | null | undefined, name: string) => (e ? [...e.children].find((c) => c.localName === name) ?? null : null);
const children = (e: Element | null | undefined, name: string) => (e ? [...e.children].filter((c) => c.localName === name) : []);
const path = (e: Element | null | undefined, ...names: string[]) => names.reduce<Element | null>((h, n) => child(h, n), e ?? null);
const num = (e: Element | null | undefined, a: string, fallback = 0) => { const n = Number(e?.getAttribute(a) ?? NaN); return Number.isFinite(n) ? n : fallback; };
const rAttr = (e: Element | null | undefined, name: string) => e?.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", name) ?? null;
const R_EMBED = "embed";

type Rels = Map<string, { target: string; type: string }>;
interface ThemeColors { [name: string]: string }

const hex2 = (n: number) => Math.round(Math.max(0, Math.min(255, n))).toString(16).padStart(2, "0");

function colorOf(holder: Element | null, theme: ThemeColors): string | null {
  const k = holder?.firstElementChild;
  if (!k) return null;
  let hex = k.localName === "srgbClr" ? k.getAttribute("val") : k.localName === "sysClr" ? k.getAttribute("lastClr") ?? "000000"
    : k.localName === "schemeClr" ? theme[{ tx1: "dk1", bg1: "lt1", tx2: "dk2", bg2: "lt2" }[k.getAttribute("val") ?? ""] ?? k.getAttribute("val") ?? ""] : k.localName === "prstClr" ? { white: "FFFFFF", black: "000000" }[k.getAttribute("val") ?? ""] : null;
  if (!hex || !/^[0-9a-f]{6}$/i.test(hex)) return null;
  const mod = num(child(k, "lumMod"), "val", 100_000) / 100_000, off = num(child(k, "lumOff"), "val") / 100_000;
  let rgb = [0, 2, 4].map((i) => parseInt(hex!.slice(i, i + 2), 16));
  rgb = rgb.map((c) => c * mod + 255 * off);
  const alpha = num(child(k, "alpha"), "val", 100_000) / 100_000;
  if (alpha < 1) return `rgba(${rgb.map((c) => Math.round(Math.min(255, c))).join(",")},${+alpha.toFixed(3)})`;
  hex = rgb.map(hex2).join("");
  return `#${hex.toUpperCase()}`;
}

function gradientOf(g: Element | null, theme: ThemeColors): GradientFill | null {
  const stops = children(child(g, "gsLst"), "gs").sort((a, b) => num(a, "pos") - num(b, "pos"));
  const from = colorOf(stops[0] ?? null, theme), to = colorOf(stops[stops.length - 1] ?? null, theme);
  if (!from || !to) return null;
  return { type: child(g, "path") ? "radial" : "linear", from, to, angle: num(child(g, "lin"), "ang") / 60_000 } as GradientFill;
}

/* --------------------------------------------------------------- converting */

interface Box { x: number; y: number; w: number; h: number; rot: number; flipH: boolean; flipV: boolean }
/** From coordinates inside a group to coordinates on the slide. */
type Transform = (v: Box) => Box;

function boxOf(xfrm: Element | null): Box | null {
  const off = child(xfrm, "off"), ext = child(xfrm, "ext");
  if (!off || !ext) return null;
  return {
    x: num(off, "x") / EMU, y: num(off, "y") / EMU, w: num(ext, "cx") / EMU, h: num(ext, "cy") / EMU,
    rot: num(xfrm, "rot") / 60_000, flipH: xfrm?.getAttribute("flipH") === "1", flipV: xfrm?.getAttribute("flipV") === "1",
  };
}

/** PowerPoint rotates around the center, the editor around the top-left corner. */
function place(v: Box) {
  const r = (v.rot * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
  return {
    x: v.x + v.w / 2 - ((v.w / 2) * c - (v.h / 2) * s), y: v.y + v.h / 2 - ((v.w / 2) * s + (v.h / 2) * c),
    width: Math.max(1, v.w), height: Math.max(1, v.h), rotation: v.rot,
  };
}

/** A custGeom as a path in a 100 by 100 box. */
function pathOf(geom: Element | null): { d: string; rect: boolean } | null {
  const p = children(child(geom, "pathLst"), "path");
  if (!p.length) return null;
  let d = "";
  const points: Array<[number, number]> = [];
  let curved = false;
  for (const sub of p) {
    const w = num(sub, "w") || 1, h = num(sub, "h") || 1;
    const pt = (e: Element): [number, number] => { const q: [number, number] = [(num(e, "x") / w) * 100, (num(e, "y") / h) * 100]; points.push(q); return q; };
    const fmt = (l: Element[]) => l.map(pt).map(([x, y]) => `${+x.toFixed(3)} ${+y.toFixed(3)}`).join(" ");
    for (const c of sub.children) {
      const l = children(c, "pt");
      if (c.localName === "moveTo") d += `M${fmt(l)}`;
      else if (c.localName === "lnTo") d += `L${fmt(l)}`;
      else if (c.localName === "cubicBezTo") { curved = true; d += `C${fmt(l)}`; }
      else if (c.localName === "quadBezTo") { curved = true; d += `Q${fmt(l)}`; }
      else if (c.localName === "close") d += "Z";
      else if (c.localName === "arcTo") return null;
    }
  }
  const onEdge = (n: number) => n < 0.5 || n > 99.5;
  return { d, rect: !curved && p.length === 1 && points.length <= 5 && points.every(([x, y]) => onEdge(x) && onEdge(y)) };
}

const FAMILIES = new Map(FONTS.map((f) => [f.family.toLowerCase().replace(/\s+/g, ""), f.family]));
/** "Montserrat Bold" becomes Montserrat plus bold. Unknown fonts become Inter. */
function fontOf(name: string | null): { family: string; bold: boolean; italic: boolean; known: boolean } {
  const bold = /\b(bold|heavy|black|extra\s?bold|semi-?bold)\b/i.test(name ?? ""), italic = /\bitalics?\b/i.test(name ?? "");
  const candidates = [name ?? "", (name ?? "").replace(/\b(bold|heavy|black|medium|light|thin|extra|semi|ultra|italics?|regular)\b/gi, "").replace(/-/g, " ")];
  for (const o of candidates) {
    const f = FAMILIES.get(o.toLowerCase().replace(/\s+/g, ""));
    if (f) return { family: f, bold, italic, known: true };
  }
  return { family: "Inter", bold, italic, known: false };
}

export async function readPptx(file: File, name: string, notify: (t: string) => void): Promise<ImportedDesign> {
  const readEntry = await openZip(await file.arrayBuffer());
  const xml = async (p: string): Promise<Element | null> => {
    const b = await readEntry(p);
    if (!b) return null;
    const d = new DOMParser().parseFromString(new TextDecoder().decode(b), "application/xml");
    return d.querySelector("parsererror") ? null : d.documentElement;
  };
  const relsOf = async (part: string): Promise<Rels> => {
    const i = part.lastIndexOf("/"), dir = part.slice(0, i);
    const r = await xml(`${dir}/_rels/${part.slice(i + 1)}.rels`);
    return new Map(children(r, "Relationship").map((e) => {
      const t = e.getAttribute("Target") ?? "";
      const segments = t.startsWith("/") ? [] : dir.split("/");
      for (const s of t.replace(/^\//, "").split("/")) { if (s === "..") segments.pop(); else if (s !== ".") segments.push(s); }
      return [e.getAttribute("Id") ?? "", { target: segments.join("/"), type: (e.getAttribute("Type") ?? "").split("/").pop() ?? "" }];
    }));
  };
  const byType = (r: Rels, type: string) => [...r.values()].find((x) => x.type === type)?.target;

  const pres = await xml("ppt/presentation.xml");
  if (!pres) throw new Error("This isn't a readable PowerPoint file.");
  const presRels = await relsOf("ppt/presentation.xml");
  const size = child(pres, "sldSz");
  const width = Math.round(num(size, "cx", 12_192_000) / EMU), height = Math.round(num(size, "cy", 6_858_000) / EMU);
  const theme: ThemeColors = {};
  const themePath = byType(presRels, "theme");
  for (const k of (themePath ? path(await xml(themePath), "themeElements", "clrScheme") : null)?.children ?? []) {
    const c = colorOf(k, {});
    if (c) theme[k.localName] = c.slice(1);
  }

  let skipped = 0;
  const uploaded = new Map<string, Promise<string>>();
  const bitmaps = new Map<string, Promise<HTMLImageElement | null>>();

  const image = (target: string) => {
    if (!bitmaps.has(target)) bitmaps.set(target, (async () => {
      const b = await readEntry(target);
      if (!b) return null;
      const ext = target.split(".").pop()!.toLowerCase();
      const mime = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", gif: "image/gif", svg: "image/svg+xml", webp: "image/webp" }[ext];
      if (!mime) return null;
      const i = new Image();
      i.src = URL.createObjectURL(new Blob([b as BlobPart], { type: mime }));
      try { await i.decode(); return i; } catch { return null; }
    })());
    return bitmaps.get(target)!;
  };

  /** Crop and shape are baked into the image itself; the editor only knows whole images. */
  const makeImage = async (fill: Element, rels: Rels, v: Box, shape: string | null, title: string): Promise<AnyElement | null> => {
    const blip = child(fill, "blip");
    const target = rels.get(rAttr(blip, R_EMBED) ?? "")?.target;
    const source = target ? await image(target) : null;
    if (!target || !source) { skipped += 1; return null; }
    const src = child(fill, "srcRect"), stretch = path(fill, "stretch", "fillRect");
    const d = (e: Element | null, a: string) => num(e, a) / 100_000;
    const bw = source.naturalWidth || 1000, bh = source.naturalHeight || 1000;
    // Where the whole image sits, measured in the box (0 to 1).
    const vx = d(stretch, "l"), vy = d(stretch, "t"), vw = 1 - vx - d(stretch, "r"), vh = 1 - vy - d(stretch, "b");
    const sx = d(src, "l") * bw, sy = d(src, "t") * bh, sw = bw - sx - d(src, "r") * bw, sh = bh - sy - d(src, "b") * bh;
    const whole = [vx, vy, vw - 1, vh - 1, sx, sy, sw - bw, sh - bh].every((n) => Math.abs(n) < 0.004 * Math.max(1, bw)) && Math.abs(vx) < 0.004 && Math.abs(vy) < 0.004 && Math.abs(vw - 1) < 0.004 && Math.abs(vh - 1) < 0.004;
    const alpha = num(child(blip, "alphaModFix"), "amt", 100_000) / 100_000;
    const key = whole && !shape ? target : `${target}|${[vx, vy, vw, vh, sx, sy, sw, sh, v.w / v.h].map((n) => n.toFixed(3)).join()}|${shape ?? ""}`;
    let w = bw, h = bh;
    if (!uploaded.has(key)) uploaded.set(key, (async () => {
      if (whole && !shape) return (await uploadMedia(await (await fetch(source.src)).blob(), title, { hidden: true })).url;
      const scale = Math.min(4, Math.max(1, sw / Math.max(1, vw * v.w)), 4000 / Math.max(v.w, v.h));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(v.w * scale)); c.height = Math.max(1, Math.round(v.h * scale));
      const ctx = c.getContext("2d")!;
      if (shape) { const p = new Path2D(); p.addPath(new Path2D(shape), new DOMMatrix().scale(c.width / 100, c.height / 100)); ctx.clip(p); }
      ctx.drawImage(source, sx, sy, sw, sh, vx * c.width, vy * c.height, vw * c.width, vh * c.height);
      const blob = await new Promise<Blob | null>((resolve) => c.toBlob(resolve, "image/png"));
      if (!blob) throw new Error("A photo in the presentation couldn't be processed.");
      return (await uploadMedia(blob, title, { hidden: true })).url;
    })());
    const url = await uploaded.get(key)!;
    if (!(whole && !shape)) { w = Math.round(v.w * 2); h = Math.round(v.h * 2); }
    return createImageElement(url, w, h, { ...place(v), radius: 0, flipH: v.flipH, flipV: v.flipV, name: title, ...(alpha < 1 ? { opacity: alpha } : {}) });
  };

  const makeText = (sp: Element, v: Box, base: Element | null): TextElement | null => {
    const tb = child(sp, "txBody");
    const paragraphs = children(tb, "p");
    const lines = paragraphs.map((p) => [...p.children].map((c) => c.localName === "br" ? "\n" : c.localName === "r" || c.localName === "fld" ? child(c, "t")?.textContent ?? "" : "").join(""));
    const text = lines.join("\n").replace(/\s+$/, "");
    if (!text.trim()) return null;
    const run = paragraphs.flatMap((p) => children(p, "r")).find((r) => (child(r, "t")?.textContent ?? "").trim());
    const list = path(tb, "lstStyle", "lvl1pPr") ?? path(base, "lstStyle", "lvl1pPr");
    const r = child(run ?? null, "rPr"), def = child(list, "defRPr"), firstP = child(paragraphs.find((p) => child(p, "r")) ?? null, "pPr");
    const attr = (a: string) => r?.getAttribute(a) ?? def?.getAttribute(a) ?? null;
    const scale = num(path(tb, "bodyPr", "normAutofit"), "fontScale", 100_000) / 100_000;
    const fontSize = Math.max(4, ((Number(attr("sz") ?? 1800) / 100) * 4 / 3) * scale);
    const font = fontOf(child(r, "latin")?.getAttribute("typeface") ?? child(def, "latin")?.getAttribute("typeface") ?? null);
    const pct = path(firstP ?? list, "lnSpc", "spcPct"), pts = path(firstP ?? list, "lnSpc", "spcPts");
    const align = firstP?.getAttribute("algn") ?? list?.getAttribute("algn") ?? "l";
    const lineHeight = pts ? ((num(pts, "val") / 100) * 4 / 3) / fontSize : (num(pct, "val", 100_000) / 100_000) * 1.2;
    const anchor = child(tb, "bodyPr")?.getAttribute("anchor");
    const needed = text.split("\n").length * fontSize * lineHeight;
    const free = Math.max(0, v.h - needed);
    const shift = anchor === "ctr" ? free / 2 : anchor === "b" ? free : 0;
    const bullet = child(firstP, "buChar") ? "bullet" : child(firstP, "buAutoNum") ? "number" : undefined;
    return createTextElement({
      ...place({ ...v, y: v.y + shift, h: Math.max(v.h - shift, fontSize) }), name: "Text", text, fontSize: +fontSize.toFixed(2), fontFamily: font.family,
      bold: attr("b") === "1" || font.bold, italic: attr("i") === "1" || font.italic, underline: (attr("u") ?? "none") !== "none", strike: (attr("strike") ?? "noStrike") !== "noStrike",
      uppercase: attr("cap") === "all", fill: colorOf(child(r, "solidFill"), theme) ?? colorOf(child(def, "solidFill"), theme) ?? (theme.dk1 ? `#${theme.dk1}` : "#000000"),
      align: ({ ctr: "center", r: "right", just: "justify" } as Record<string, string>)[align] as TextElement["align"] ?? "left",
      lineHeight: +Math.max(0.6, lineHeight).toFixed(3), letterSpacing: ((Number(attr("spc") ?? 0) / 100) * 4) / 3, ...(bullet ? { listStyle: bullet as "bullet" | "number" } : {}),
    });
  };

  const walk = async (tree: Element, rels: Rels, transform: Transform, out: AnyElement[], placeholders: Map<string, Element>): Promise<void> => {
    for (const e of tree.children) {
      const tag = e.localName;
      if (tag === "grpSp") {
        const x = path(e, "grpSpPr", "xfrm"), g = boxOf(x), c0 = child(x, "chOff"), c1 = child(x, "chExt");
        if (!g || !c0 || !c1) { await walk(e, rels, transform, out, placeholders); continue; }
        const kw = num(c1, "cx") / EMU || 1, kh = num(c1, "cy") / EMU || 1, kx = num(c0, "x") / EMU, ky = num(c0, "y") / EMU;
        await walk(e, rels, (v) => {
          const fx = g.w / kw, fy = g.h / kh;
          const inner = { ...v, x: g.x + (v.x - kx) * fx, y: g.y + (v.y - ky) * fy, w: v.w * fx, h: v.h * fy };
          if (g.flipH) { inner.x = 2 * g.x + g.w - inner.x - inner.w; inner.flipH = !inner.flipH; inner.rot = -inner.rot; }
          if (g.flipV) { inner.y = 2 * g.y + g.h - inner.y - inner.h; inner.flipV = !inner.flipV; inner.rot = -inner.rot; }
          // The group rotates around its own center, and every child rotates with it.
          const r = (g.rot * Math.PI) / 180, mx = g.x + g.w / 2, my = g.y + g.h / 2;
          const dx = inner.x + inner.w / 2 - mx, dy = inner.y + inner.h / 2 - my;
          return transform({ ...inner, x: mx + dx * Math.cos(r) - dy * Math.sin(r) - inner.w / 2, y: my + dx * Math.sin(r) + dy * Math.cos(r) - inner.h / 2, rot: inner.rot + g.rot });
        }, out, placeholders);
        continue;
      }
      if (tag === "graphicFrame") { skipped += 1; continue; }
      if (tag !== "sp" && tag !== "pic" && tag !== "cxnSp") continue;
      const ph = path(e, "nvSpPr", "nvPr", "ph");
      const base = ph ? placeholders.get(`i${ph.getAttribute("idx") ?? ""}`) ?? placeholders.get(`t${ph.getAttribute("type") ?? "body"}`) ?? null : null;
      const own = boxOf(path(e, "spPr", "xfrm")) ?? boxOf(path(base, "spPr", "xfrm"));
      if (!own) continue;
      const v = transform(own), pr = child(e, "spPr");
      const title = [...e.children].map((c) => child(c, "cNvPr")).find(Boolean)?.getAttribute("name") ?? "Element";
      const geom = pathOf(child(pr, "custGeom")), preset = child(pr, "prstGeom")?.getAttribute("prst") ?? null;
      const ln = child(pr, "ln"), stroke = child(ln, "noFill") ? null : colorOf(child(ln, "solidFill"), theme), strokeWidth = num(ln, "w", 9525) / EMU;
      const blip = tag === "pic" ? child(e, "blipFill") : child(pr, "blipFill");
      if (blip) {
        const shape = preset === "ellipse" ? "M50 0A50 50 0 1 1 50 100A50 50 0 1 1 50 0Z" : geom && !geom.rect ? geom.d : null;
        const b = await makeImage(blip, rels, v, shape, title);
        if (b) out.push(b);
      } else if (tag === "cxnSp" || preset === "line") {
        const r = (v.rot * Math.PI) / 180, angle = Math.atan2(v.flipV !== v.flipH ? -v.h : v.h, v.w) + r, l = Math.hypot(v.w, v.h);
        out.push(createLineElement({ x: v.x + v.w / 2 - (Math.cos(angle) * l) / 2, y: v.y + v.h / 2 - (Math.sin(angle) * l) / 2, width: Math.max(1, l), rotation: (angle * 180) / Math.PI, stroke: stroke ?? "#000000", strokeWidth: Math.max(1, strokeWidth), dashed: !!child(ln, "prstDash") && child(ln, "prstDash")?.getAttribute("val") !== "solid", name: "Line" }));
      } else if (geom || preset) {
        const color = colorOf(child(pr, "solidFill"), theme), gradient = gradientOf(child(pr, "gradFill"), theme);
        if (color || gradient || (stroke && ln)) {
          const baseEl = { ...place(v), fill: color ?? (gradient ? gradient.from : "transparent"), ...(gradient ? { fillGradient: gradient } : {}), stroke: stroke ?? "transparent", strokeWidth: stroke ? strokeWidth : 0, name: title };
          if (geom && !geom.rect) out.push(createShapeElement("path", { ...baseEl, pathData: geom.d }));
          else if (preset === "ellipse") out.push(createShapeElement("ellipse", baseEl));
          else if (preset === "triangle") out.push(createShapeElement("triangle", baseEl));
          else out.push(createShapeElement("rect", { ...baseEl, cornerRadius: preset === "roundRect" ? Math.min(v.w, v.h) * (Number(/val (\d+)/.exec(path(pr, "prstGeom", "avLst", "gd")?.getAttribute("fmla") ?? "")?.[1] ?? 16_667) / 100_000) : 0 }));
        }
      }
      if (tag === "sp") { const t = makeText(e, v, child(base, "txBody")); if (t) out.push(t); }
    }
  };

  const placeholdersOf = (d: Element | null, m: Map<string, Element>) => {
    for (const sp of children(path(d, "cSld", "spTree"), "sp")) {
      const ph = path(sp, "nvSpPr", "nvPr", "ph");
      if (!ph) continue;
      if (ph.getAttribute("idx")) m.set(`i${ph.getAttribute("idx")}`, sp);
      m.set(`t${ph.getAttribute("type") ?? "body"}`, sp);
    }
    return m;
  };

  const slides = children(child(pres, "sldIdLst"), "sldId").map((s) => presRels.get(rAttr(s, "id") ?? "")?.target).filter((d): d is string => !!d);
  if (!slides.length) throw new Error("This presentation has no slides.");
  const pages: PageData[] = [];
  for (const [i, part] of slides.entries()) {
    notify(`Slide ${i + 1} of ${slides.length}`);
    const slide = await xml(part), rels = await relsOf(part);
    const page = createPage();
    const layoutPath = byType(rels, "slideLayout"), layout = layoutPath ? await xml(layoutPath) : null, layoutRels = layoutPath ? await relsOf(layoutPath) : new Map();
    const masterPath = byType(layoutRels, "slideMaster"), master = masterPath ? await xml(masterPath) : null, masterRels = masterPath ? await relsOf(masterPath) : new Map();
    const placeholders = placeholdersOf(layout, placeholdersOf(master, new Map()));
    for (const [d, r] of [[slide, rels], [layout, layoutRels], [master, masterRels]] as Array<[Element | null, Rels]>) {
      const bg = path(d, "cSld", "bg"), pr = child(bg, "bgPr");
      if (!bg) continue;
      const color = colorOf(child(pr, "solidFill"), theme) ?? colorOf(child(bg, "bgRef"), theme), gradient = gradientOf(child(pr, "gradFill"), theme), blip = child(pr, "blipFill");
      if (blip) { const b = await makeImage(blip, r, { x: 0, y: 0, w: width, h: height, rot: 0, flipH: false, flipV: false }, null, "Background"); if (b) page.elements.push(b); }
      if (gradient) page.elements.push(createShapeElement("rect", { x: 0, y: 0, width, height, cornerRadius: 0, fill: gradient.from, fillGradient: gradient, name: "Background" }));
      else if (color) page.background = { type: "solid", color };
      break;
    }
    const tree = path(slide, "cSld", "spTree");
    if (tree) await walk(tree, rels, (v) => v, page.elements, placeholders);
    const notesPath = byType(rels, "notesSlide");
    if (notesPath) {
      const sp = children(path(await xml(notesPath), "cSld", "spTree"), "sp").find((x) => path(x, "nvSpPr", "nvPr", "ph")?.getAttribute("type") === "body");
      const t = children(child(sp ?? null, "txBody"), "p").map((p) => children(p, "r").map((r) => child(r, "t")?.textContent ?? "").join("")).join("\n").trim();
      if (t) page.notes = t;
    }
    pages.push(page);
  }
  for (const b of bitmaps.values()) { const i = await b; if (i) URL.revokeObjectURL(i.src); }
  return { name, width, height, pages, skipped };
}
