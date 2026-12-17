// Loads fonts on demand. Konva doesn't redraw by itself when a font arrives, so
// this file dispatches `easel:fonts-loaded`.

import { customFonts } from '../../../data/fonts'
import { FONTS } from './catalog'
import type { AnyElement, PageData } from '../types'

function broadcastFontsLoaded() {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent('easel:fonts-loaded'))
}

/**
 * URL of a single font file.
 *
 * All fonts come from Fontsource on jsDelivr: the same open fonts as Google
 * Fonts, but without Google, with CORS, and also as ttf. The ttf part matters
 * because a PDF can only embed ttf. The service worker caches them afterwards.
 */
export function fontFileUrl(family: string, weight: number, italic: boolean, format: 'woff2' | 'ttf'): string {
  const style = italic ? 'italic' : 'normal'
  const id = family.toLowerCase().replace(/[^a-z0-9]+/g, '-')
  return `https://cdn.jsdelivr.net/fontsource/fonts/${id}@5/latin-${weight}-${style}.${format}`
}

function loadFace(family: string, weight: number, weightRange: string, italic: boolean): Promise<void> {
  const face = new FontFace(family, `url(${fontFileUrl(family, weight, italic, 'woff2')}) format("woff2")`, {
    weight: weightRange,
    style: italic ? 'italic' : 'normal',
  })
  document.fonts.add(face)
  return face.load().then(() => undefined)
}

const pending = new Map<string, Promise<void>>()

/** Loads a font from the catalog when needed. Repeat calls are free. */
export function ensureFontLoaded(family: string): void {
  void loadFont(family)
}

/** Same, but returns a promise: an export must not start too early. */
export function loadFont(family: string): Promise<void> {
  if (typeof document === 'undefined' || !family) return Promise.resolve()
  const running = pending.get(family)
  if (running) return running
  const entry = FONTS.find((f) => f.family === family)
  if (!entry) return Promise.resolve()
  const weights = entry.weights.split(',').map(Number)
  const closest = (target: number) => weights.reduce((a, b) => (Math.abs(b - target) < Math.abs(a - target) ? b : a))
  // An element only knows regular and bold. If a family has no 400 or 700, the
  // closest weight takes its place.
  const regular = closest(400)
  const bold = closest(700)
  const jobs = [loadFace(family, regular, regular === bold ? '100 900' : '100 500', false)]
  if (bold !== regular) jobs.push(loadFace(family, bold, '600 900', false))
  const p = Promise.allSettled(jobs).then((results) => {
    // Offline: try again next time.
    if (results[0].status === 'rejected') pending.delete(family)
    broadcastFontsLoaded()
  })
  pending.set(family, p)
  return p
}

/** Every font a design uses, including inside groups and tables. */
function families(pages: PageData[]): Set<string> {
  const out = new Set<string>()
  const loop = (els: AnyElement[] | undefined) => {
    for (const el of els ?? []) {
      const f = (el as { fontFamily?: string }).fontFamily
      if (f) out.add(f)
      if (el.type === 'group') loop(el.children)
    }
  }
  for (const p of pages) loop(p.elements)
  return out
}

export function ensureDocumentFonts(pages: PageData[] | undefined): Promise<void> {
  if (!pages?.length) return Promise.resolve()
  const names = [...families(pages)]
  const hasUnknown = names.some((n) => !FONTS.some((f) => f.family === n))
  return Promise.all([...names.map(loadFont), ...(hasUnknown ? [loadCustomFonts()] : [])]).then(() => undefined)
}

// ── custom (uploaded) fonts ───────────────────────────────────

export interface CustomFont {
  id: string
  family: string
  url: string
  format: string
}

const customRegistered = new Map<string, Promise<void>>()
/** Custom fonts uploaded as ttf; only those can be embedded in a PDF. */
const customTtf = new Map<string, string>()
export const customTtfUrl = (family: string): string | null => customTtf.get(family) ?? null

/** register an uploaded font with the document FontFace set */
export function registerCustomFont(font: CustomFont): Promise<void> {
  if (typeof document === 'undefined') return Promise.resolve()
  if (font.format === 'ttf') customTtf.set(font.family, font.url)
  const existing = customRegistered.get(font.id)
  if (existing) return existing
  const p = (async () => {
    const res = await fetch(font.url)
    if (!res.ok) throw new Error(`font fetch failed (${res.status})`)
    const buf = await res.arrayBuffer()
    const face = new FontFace(font.family, buf, { weight: '400 700' })
    await face.load()
    document.fonts.add(face)
    broadcastFontsLoaded()
  })().catch((err) => {
    // failed registrations may be retried on next panel open
    customRegistered.delete(font.id)
    throw err
  })
  customRegistered.set(font.id, p)
  return p
}

/** Fetches the uploaded fonts and registers them with the browser. */
export async function loadCustomFonts(): Promise<CustomFont[]> {
  try {
    const fonts = await customFonts()
    await Promise.allSettled(fonts.map((f) => registerCustomFont(f)))
    return fonts
  } catch {
    return []
  }
}
