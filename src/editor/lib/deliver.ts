// Hands files to the user. On a computer that's a download; on a phone it's the
// device share sheet, because only there do "Save to Photos" and Instagram show up.
// Several files become one zip on a computer.
import { ZipWriter } from './pptx/zip-writer'

export function download(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30_000)
}

export async function zip(files: File[], name: string): Promise<File> {
  const z = new ZipWriter()
  // Image formats are already compressed; compressing again only costs time.
  for (const f of files) await z.addBytes(f.name, new Uint8Array(await f.arrayBuffer()), { store: true })
  return new File([(await z.finalize()) as BlobPart], `${name}.zip`, { type: 'application/zip' })
}

export function canShareFiles(files: File[]): boolean {
  return matchMedia('(pointer: coarse)').matches && typeof navigator.canShare === 'function' && navigator.canShare({ files })
}

/** Must be called from within a tap or click; iOS refuses otherwise. */
export async function shareFiles(files: File[]): Promise<boolean> {
  try {
    await navigator.share({ files })
    return true
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return false
    throw e
  }
}

export async function renderToBlob(dataUrl: string): Promise<Blob> {
  return (await fetch(dataUrl)).blob()
}

export function safeFileName(name: string): string {
  return name.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase()
    .replace(/[^a-z0-9-_ ]/g, '').replace(/\s+/g, '-').replace(/-+/g, '-') || 'design'
}

/** "1-3, 5" becomes [0,1,2,4]. Returns null for invalid input. */
export function readPages(text: string, total: number): number[] | null {
  const out = new Set<number>()
  for (const part of text.split(',').map((d) => d.trim()).filter(Boolean)) {
    const m = /^(\d+)(?:\s*-\s*(\d+))?$/.exec(part)
    if (!m) return null
    const a = Number(m[1])
    const b = Number(m[2] ?? m[1])
    if (a < 1 || b < a || b > total) return null
    for (let i = a; i <= b; i += 1) out.add(i - 1)
  }
  return out.size ? [...out].sort((x, y) => x - y) : null
}
