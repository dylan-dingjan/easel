// Renders single pages to image files without opening the editor. Uses the same
// renderer as the video export, so the result matches what you get there.
import { ensureDocumentFonts } from './fonts/loader'
import type { AnyElement, PageData } from './types'
import { buildTimeline, createRenderSession } from './video-export'

/** Strips what doesn't belong in a still image: animations, and the dashed outline of an empty photo frame. */
function toStill(p: PageData): PageData {
  const elements = p.elements
    .filter((e) => !(e.type === 'frame' && !e.src))
    .map((e) => ({ ...e, animation: undefined }) as AnyElement)
  return { ...p, elements, transition: undefined }
}

export async function pagesToBlobs(pages: PageData[], width: number, height: number): Promise<Blob[]> {
  const stills = pages.map(toStill)
  await ensureDocumentFonts(stills)
  const out: Blob[] = []
  // One session per page: ten large photos at once is too much for a phone.
  for (const p of stills) {
    const { segments } = buildTimeline([p])
    const session = await createRenderSession({ designWidth: width, designHeight: height, pages: [p] }, width, height, segments, 1)
    try {
      session.renderFrameAt(0, 0)
      const blob = await new Promise<Blob | null>((ok) => session.canvas.toBlob(ok, 'image/jpeg', 0.93))
      if (!blob) throw new Error("Couldn't create the image.")
      out.push(blob)
    } finally {
      session.destroy()
    }
  }
  return out
}
