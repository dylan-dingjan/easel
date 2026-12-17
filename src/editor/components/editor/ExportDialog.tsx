import { useEffect, useState } from 'react'
import { Share2 } from 'lucide-react'
import { Download, Loader2, FileImage, FileType2, FileCode2, Film, ImagePlay, Presentation } from 'lucide-react'
import { useEditorStore } from '@/store/editor-store'
import { captureStage, canvasBridge } from './canvas/canvas-bridge'
import { loadImages } from './canvas/use-loaded-image'
import { exportDesignToSVGs } from '@/lib/svg-export'
import { collectImageSources } from '@/lib/video-export'
import { ensureDocumentFonts } from '@/lib/fonts/loader'
import { safeFileName, shareFiles, download, canShareFiles, readPages, renderToBlob, zip } from '@/lib/deliver'
import {
  chooseVideoExportEngine,
  computeExportSize,
  detectVideoFormat,
  detectWebCodecsVideoSupport,
  buildTimeline,
  estimateVideoDuration,
  exportVideo,
  pagesHaveAutoplayAudio,
  pagesHaveSfxCues,
  pagesHaveAutoplayVideo,
  type VideoExportEngineDecision,
} from '@/lib/video-export'
import { planGifFrames, selectGifPages, type GifPageRange } from '@/lib/gif-plan'
import { assertWebpDataUrl, canvasEncodesWebp } from '@/lib/webp-plan'
import {
  QUALITY_PRESETS,
  estimateRasterBytes,
  formatEstimate,
  formatSupports,
  presetFor,
} from '@/lib/export-options'
import { toast } from '@/hooks/use-toast'
import { Progress } from '@/components/ui/progress'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { cn } from '@/lib/utils'

const SCALES = [
  { id: 1, label: '1×', hint: 'Standard' },
  { id: 2, label: '2×', hint: 'Sharp' },
  { id: 3, label: '3×', hint: 'Sharpest' },
]

const FORMATS = [
  { id: 'png', label: 'PNG', hint: 'Crisp, supports transparency', icon: FileImage },
  { id: 'jpg', label: 'JPG', hint: 'Smaller file', icon: FileImage },
  { id: 'webp', label: 'WebP', hint: 'Smallest file', icon: FileImage },
  { id: 'pdf', label: 'PDF', hint: 'For sharing and print', icon: FileType2 },
  { id: 'pptx', label: 'PPTX', hint: 'PowerPoint, editable', icon: Presentation },
  { id: 'svg', label: 'SVG', hint: 'Vector, editable', icon: FileCode2 },
  { id: 'mp4', label: 'Video', hint: 'With animations and sound', icon: Film },
  { id: 'gif', label: 'GIF', hint: 'Loops forever', icon: ImagePlay },
] as const

/** v0.15 (R5): GIF export options — size caps, centisecond-friendly
 *  frame rates, and dithering (the roadmap acceptance: "size cap +
 *  dithering options"). */
const GIF_SIZES = [
  { id: 480, label: 'Small', hint: '480 px' },
  { id: 720, label: 'Medium', hint: '720 px' },
  { id: 1080, label: 'Large', hint: '1080 px' },
] as const

const GIF_FPSES = [
  { id: 10, label: '10 fps', hint: 'Smallest file' },
  { id: 15, label: '15 fps', hint: 'Good balance' },
  { id: 20, label: '20 fps', hint: 'Smooth' },
] as const

type FormatId = (typeof FORMATS)[number]['id']

export function ExportDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const name = useEditorStore((s) => s.designName)
  const pages = useEditorStore((s) => s.pages)
  const setCurrentPage = useEditorStore((s) => s.setCurrentPage)
  const currentPage = useEditorStore((s) => s.currentPage)

  const [format, setFormat] = useState<FormatId>('png')
  const [scale, setScale] = useState(2)
  const [pageScope, setPageScope] = useState<'current' | 'all' | 'range'>('all')
  const [pageRange, setPageRange] = useState('')
  /** Phone: files ready to share. Sharing is only allowed right after a tap, so
   *  a second tap is needed once the files are made. */
  const [ready, setReady] = useState<File[] | null>(null)
  useEffect(() => { if (!open) setReady(null) }, [open])
  const closeReady = () => { setReady(null); onOpenChange(false) }
  const selectedPages = pageScope === 'all' ? pages.map((_, i) => i) : pageScope === 'current' ? [currentPage] : readPages(pageRange, pages.length)
  // issue #145: transparent page background (PNG/WebP only) and the
  // quality preset for the lossy encoders (JPG/WebP) — default High
  // keeps today's exact bytes for users who never touch the controls
  const [transparentBg, setTransparentBg] = useState(false)
  const [qualityPreset, setQualityPreset] = useState<'low' | 'medium' | 'high'>('high')
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState<number | null>(null)
  const [progressLabel, setProgressLabel] = useState('')
  // v0.15 (R5): GIF options — size cap, frame rate, dithering, and
  // the page range ("a social-loop GIF from any page range")
  const [gifSize, setGifSize] = useState<number>(720)
  const [gifFps, setGifFps] = useState<number>(15)
  const [gifDither, setGifDither] = useState(true)
  const [gifRangeMode, setGifRangeMode] = useState<'current' | 'all' | 'range'>('all')
  const [gifFrom, setGifFrom] = useState(1)
  const [gifTo, setGifTo] = useState(pages.length)
  const videoFormat = detectVideoFormat()
  const videoDuration = estimateVideoDuration(pages)
  // v0.15 R2: which engine will exportVideo use for THIS design?
  // (audio designs keep MediaRecorder; silent designs get WebCodecs)
  const [engine, setEngine] = useState<VideoExportEngineDecision | null>(null)
  const [makesMp4, setMakesMp4] = useState(false)
  useEffect(() => {
    let live = true
    void (async () => {
      const { width, height } = computeExportSize(
        canvasBridge.pageWidth || 1080,
        canvasBridge.pageHeight || 1080,
        scale === 3 ? 1920 : scale === 2 ? 1440 : 960,
      )
      const wc = await detectWebCodecsVideoSupport(width, height)
      const mr = detectVideoFormat()
      const decision = chooseVideoExportEngine({
        webcodecs: wc.supported,
        mediaRecorder: mr !== null,
        mediaRecorderAudio: mr?.audio ?? false,
        hasPageAudio: pagesHaveAutoplayAudio(pages),
        // v0.22: transition/element SFX are timeline audio too — the
        // dialog's engine note must match what exportVideo will do
        hasSfxCues: pagesHaveSfxCues(pages),
      })
      if (live) {
        setEngine(decision)
        setMakesMp4(wc.codecId === 'avc')
      }
    })()
    return () => {
      live = false
    }
  }, [pages, scale])

  // Wave 5: does THIS browser's canvas actually encode WebP? Safari
  // accepts 'image/webp' in toDataURL and silently returns PNG bytes —
  // so the card is offered only where the probe passes (the
  // discipline: degrade honestly, never offer a lie with a file
  // extension). Probed once per dialog; null = not known yet.
  const [webpSupported, setWebpSupported] = useState<boolean | null>(null)
  useEffect(() => {
    let live = true
    void (async () => {
      const scratch = document.createElement('canvas')
      scratch.width = 1
      scratch.height = 1
      const supported = canvasEncodesWebp((m) => scratch.toDataURL(m, 0.8))
      if (live) setWebpSupported(supported)
    })()
    return () => {
      live = false
    }
  }, [])

  const base = safeFileName(name)
  const pageCount = selectedPages?.length ?? 0

  const deliver = async (files: File[]) => {
    if (canShareFiles(files)) { setReady(files); return }
    const out = files.length > 1 ? await zip(files, base) : files[0]
    download(out, out.name)
    toast({ title: 'Downloaded', description: out.name })
    onOpenChange(false)
  }
  const toFile = (content: Blob, fileName: string) => new File([content], fileName, { type: content.type })
  const estWidth = canvasBridge.pageWidth * scale
  const estHeight = canvasBridge.pageHeight * scale
  // issue #145: the format's option set — one table drives both the
  // UI below and the run() capture path (no scattered format checks)
  const supports = formatSupports(format)

  // GIF pre-flight: which pages, how long, how many frames — computed
  // BEFORE the export so the dialog can refuse the impossible ones
  // up front (see the caps in lib/gif-plan)
  const gifRange: GifPageRange =
    gifRangeMode === 'all'
      ? { mode: 'all' }
      : gifRangeMode === 'current'
        ? { mode: 'current', currentPage }
        : { mode: 'range', from: gifFrom, to: Math.min(gifTo, pages.length) }
  let gifPages: typeof pages | null = null
  let gifError: string | null = null
  let gifDuration = 0
  let gifFrames = 0
  try {
    gifPages = selectGifPages(pages, gifRange)
    const { total } = buildTimeline(gifPages)
    const plan = planGifFrames(total, gifFps)
    gifDuration = plan.durationSec
    gifFrames = plan.frames
  } catch (e) {
    gifError = e instanceof Error ? e.message : String(e)
  }
  const gifSize2d = computeExportSize(canvasBridge.pageWidth || 1080, canvasBridge.pageHeight || 1080, gifSize)

  const run = async () => {
    setBusy(true)
    setProgress(null)
    const savedPage = currentPage
    try {
      const pagesToExport = (selectedPages ?? []).map((i) => pages[i])
      await ensureDocumentFonts(pages)
      if (format === 'mp4') {
        if (!videoFormat) throw new Error("This browser can't create video. Try Chrome or Edge.")
        const result = await exportVideo({
          designWidth: canvasBridge.pageWidth || 1080,
          designHeight: canvasBridge.pageHeight || 1080,
          pages,
          maxWidth: scale === 3 ? 1920 : scale === 2 ? 1440 : 960,
          onProgress: (ratio, label) => {
            setProgress(Math.round(ratio * 100))
            setProgressLabel(label)
          },
        })
        await deliver([toFile(result.blob, `${base}.${result.extension}`)])
        return
      }
      if (format === 'gif') {
        if (!gifPages) throw new Error(gifError ?? 'No pages selected for the GIF.')
        // the encoder (quantizer + LZW writer) loads on demand — the
        // editor page's module graph stays as light as it was (the
        // pdf-export precedent)
        const { exportGif } = await import('@/lib/gif-export')
        const result = await exportGif({
          designWidth: canvasBridge.pageWidth || 1080,
          designHeight: canvasBridge.pageHeight || 1080,
          pages: gifPages,
          maxWidth: gifSize,
          fps: gifFps,
          dither: gifDither,
          onProgress: (ratio, label) => {
            setProgress(Math.round(ratio * 100))
            setProgressLabel(label)
          },
        })
        await deliver([toFile(result.blob, `${base}.gif`)])
        return
      }
      if (format === 'pptx') {
        // Wave 5: PowerPoint export — native editable shapes, text
        // and images; speaker notes ride along as notes slides;
        // charts/tables/embeds/plugins fall back to PNG snapshots.
        // Pages render from DATA (the PDF posture — no stage flips).
        const { inlineMediaImages } = await import('@/lib/svg-export')
        const inlined = await inlineMediaImages(pagesToExport)
        const { exportDesignToPptx } = await import('@/lib/pptx-export')
        const result = await exportDesignToPptx({
          designWidth: canvasBridge.pageWidth || 1080,
          designHeight: canvasBridge.pageHeight || 1080,
          pages: inlined,
          pixelScale: scale,
          title: name,
          onProgress: (ratio, label) => {
            setProgress(Math.round(ratio * 100))
            setProgressLabel(label)
          },
        })
        await deliver([toFile(result.blob, `${base}.pptx`)])
        return
      }
      if (format === 'svg') {
        // true vector export — no rasterization of vector elements.
        // v0.13 (P4): plugin renders are awaited FIRST (bounded by
        // the 10 s contract deadline) so their sanitized svg can be
        // embedded; missing plugins degrade to placeholder cards.
        // v0.14 (D1): media-store images inline to data URLs so the
        // file is portable (deep-copy inside — the live pages untouched)
        const { inlineMediaImages } = await import('@/lib/svg-export')
        const inlined = await inlineMediaImages(pagesToExport)
        const svgs = exportDesignToSVGs(inlined, canvasBridge.pageWidth, canvasBridge.pageHeight)
        await deliver(svgs.map((svg, k) => new File([svg], `${base}${svgs.length > 1 ? `-${selectedPages![k] + 1}` : ''}.svg`, { type: 'image/svg+xml' })))
        return
      }
      if (format === 'pdf') {
        // v0.15 (R4): vector-text PDF — real selectable, searchable text
        // with embedded subset fonts. Pages render from DATA (no stage
        // capture, no page-flip waits); anything vectors can't express
        // (emoji, plugin renders, filtered images, shadows) falls back to
        // per-element raster strips at the chosen detail level.
        const { inlineMediaImages } = await import('@/lib/svg-export')
        const inlined = await inlineMediaImages(pagesToExport)
        const { exportDesignToPdf } = await import('@/lib/pdf-export')
        const result = await exportDesignToPdf({
          designWidth: canvasBridge.pageWidth || 1080,
          designHeight: canvasBridge.pageHeight || 1080,
          pages: inlined,
          pixelScale: scale,
          title: name,
          onProgress: (ratio, label) => {
            setProgress(Math.round(ratio * 100))
            setProgressLabel(label)
          },
        })
        await deliver([toFile(result.blob, `${base}.pdf`)])
        return
      }
      const mimeType =
        format === 'png' ? 'image/png' : format === 'jpg' ? 'image/jpeg' : 'image/webp'
      // issue #145: encoder quality from the preset (High = today's
      // exact behaviour); PNG ignores the lever (lossless), JPG keeps
      // its 0.94 heritage on High, WebP its WEBP_QUALITY
      const quality =
        format === 'png' ? 1 : format === 'jpg' ? presetFor('jpg', qualityPreset) : presetFor('webp', qualityPreset)
      // issue #145: the alpha formats can skip the page background;
      // the capability table (not a scattered format check) decides
      const skipBg = supports.alpha && transparentBg
      // Load every image first: a page that is still loading would be captured with holes.
      const missed = await loadImages(collectImageSources(pagesToExport))
      if (missed) toast({ title: missed === 1 ? "One image couldn't be loaded" : `${missed} images couldn't be loaded`, description: "They're missing from the download.", variant: 'destructive' })
      const out: File[] = []
      for (const idx of selectedPages ?? []) {
        if (idx !== useEditorStore.getState().currentPage) {
          setCurrentPage(idx)
          await new Promise((r) => setTimeout(r, 260))
        }
        const url = await captureStage({ pixelScale: scale, mimeType, quality, transparentBackground: skipBg })
        if (format === 'webp') assertWebpDataUrl(url)
        if (!url.startsWith('data:image/')) throw new Error('This size is too large for this device. Choose a lower quality.')
        out.push(toFile(await renderToBlob(url), `${base}${pageCount > 1 ? `-${idx + 1}` : ''}.${format}`))
      }
      await deliver(out)
    } catch (err) {
      console.error('Export failed', err)
      toast({ title: 'Download failed', description: err instanceof Error ? err.message : undefined, variant: 'destructive' })
    } finally {
      if (savedPage !== useEditorStore.getState().currentPage) setCurrentPage(savedPage)
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      {/* max-h + internal scroll: the GIF/PPTX option sets can outgrow
          short viewports (720p) — the footer must stay reachable, the
          options scroll inside (a pre-existing clip the 8th format
          card pushed over the edge) */}
      <DialogContent className="max-h-[calc(100vh-4rem)] overflow-y-auto rounded-[2px] sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileImage size={18} className="text-(--accent)" /> Download
          </DialogTitle>
          <DialogDescription>The file is created on this device, without a watermark.</DialogDescription>
        </DialogHeader>

        <div className="space-y-5 py-2">
          <div>
            <h4 className="text-xs font-semibold text-muted-foreground mb-2">File type</h4>
            <div className="grid grid-cols-3 gap-1.5">
              {FORMATS.filter((f) => f.id !== 'webp' || webpSupported === true).map((f) => {
                const Ico = f.icon
                return (
                  <button
                    key={f.id}
                    onClick={() => setFormat(f.id)}
                    className={cn(
                      'rounded-[2px] border p-3 text-left transition-all',
                      format === f.id ? 'border-(--accent) bg-(--ink-700)' : 'border-white/10 hover:border-white/30'
                    )}
                  >
                    <div className="font-bold text-sm flex items-center gap-1.5">
                      <Ico size={13} className="text-(--accent)" /> {f.label}
                    </div>
                    <div className="text-[11px] text-muted-foreground mt-0.5">{f.hint}</div>
                  </button>
                )
              })}
            </div>
          </div>

          <div>
            <h4 className="text-xs font-semibold text-muted-foreground mb-2">Quality</h4>
            {format === 'svg' ? (
              <p className="text-[11px] text-muted-foreground py-3">
                Sharp at any size. Opens in the browser and in Illustrator or Affinity.
              </p>
            ) : format === 'pdf' ? (
              <p className="text-[11px] text-muted-foreground py-3">
                Text stays sharp and selectable, and fonts are embedded. Print formats get their real size in millimeters.
              </p>
            ) : format === 'pptx' ? (
              <p className="text-[11px] text-muted-foreground py-3">
                Text, shapes and images stay editable, and your notes come along. Charts and tables become images.
              </p>
            ) : format === 'gif' ? (
              <div className="text-[11px] text-muted-foreground space-y-3 py-1">
                <p>
                  <strong>{gifDuration.toFixed(1)}s</strong> from {gifPages ? gifPages.length : 0} {gifPages && gifPages.length > 1 ? 'pages' : 'page'}, {gifFrames} frames,{' '}
                  <strong>looping forever</strong>.
                </p>
                {pagesHaveAutoplayVideo(pages) ? (
                  <p>Autoplaying videos are included in motion. Other videos stay a still frame.</p>
                ) : null}
                <p>A GIF has <strong>no sound</strong> and is capped at 25 MB and 1800 frames.</p>
                <div>
                  <div className="grid grid-cols-3 gap-2">
                    {GIF_SIZES.map((sz) => (
                      <button
                        key={sz.id}
                        onClick={() => setGifSize(sz.id)}
                        className={cn(
                          'rounded-[2px] border p-2.5 text-center transition-all',
                          gifSize === sz.id ? 'border-(--accent) bg-(--ink-700)' : 'border-white/10 hover:border-white/30',
                        )}
                      >
                        <div className="font-bold text-sm">{sz.label}</div>
                        <div className="mt-0.5">{sz.hint}</div>
                      </button>
                    ))}
                  </div>
                  <p className="mt-1.5">Output: {gifSize2d.width} × {gifSize2d.height} px</p>
                </div>
                <div>
                  <div className="grid grid-cols-3 gap-2">
                    {GIF_FPSES.map((f) => (
                      <button
                        key={f.id}
                        onClick={() => setGifFps(f.id)}
                        className={cn(
                          'rounded-[2px] border p-2.5 text-center transition-all',
                          gifFps === f.id ? 'border-(--accent) bg-(--ink-700)' : 'border-white/10 hover:border-white/30',
                        )}
                      >
                        <div className="font-bold text-sm">{f.label}</div>
                        <div className="mt-0.5">{f.hint}</div>
                      </button>
                    ))}
                  </div>
                </div>
                <label className="flex items-center justify-between rounded-[2px] border border-white/10 px-4 py-3 cursor-pointer">
                  <span>
                    Smooth gradients
                    <span className="block font-normal">Nicer color transitions, slightly larger file</span>
                  </span>
                  <input type="checkbox" checked={gifDither} onChange={(e) => setGifDither(e.target.checked)} className="accent-(--accent) h-4 w-4" />
                </label>
                <div className="space-y-1.5">
                  <div className="flex items-center gap-4">
                    {(['all', 'current', 'range'] as const).map((m) => (
                      <label key={m} className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="radio"
                          name="gif-page-range"
                          checked={gifRangeMode === m}
                          onChange={() => setGifRangeMode(m)}
                          className="accent-(--accent)"
                        />
                        {m === 'all' ? 'All pages' : m === 'current' ? 'This page' : 'Range'}
                      </label>
                    ))}
                  </div>
                  {gifRangeMode === 'range' && (
                    <div className="flex items-center gap-2 pl-6">
                      <span>Pages</span>
                      <input
                        type="number"
                        min={1}
                        max={pages.length}
                        value={gifFrom}
                        onChange={(e) => setGifFrom(Math.max(1, Math.round(Number(e.target.value) || 1)))}
                        className="w-16 rounded-[2px] border border-white/15 !bg-(--ink-700) px-2 py-1 text-sm"
                        aria-label="First page"
                      />
                      <span>to</span>
                      <input
                        type="number"
                        min={1}
                        max={pages.length}
                        value={gifTo}
                        onChange={(e) => setGifTo(Math.max(1, Math.round(Number(e.target.value) || 1)))}
                        className="w-16 rounded-[2px] border border-white/15 !bg-(--ink-700) px-2 py-1 text-sm"
                        aria-label="Last page"
                      />
                      <span className="text-muted-foreground">of {pages.length}</span>
                    </div>
                  )}
                </div>
                {gifError ? <p className="text-red-500">{gifError}</p> : null}
              </div>
            ) : format === 'mp4' ? (
              <div className="text-[11px] text-muted-foreground space-y-1.5 py-1">
                <p>
                  <strong>{videoDuration.toFixed(1)}s</strong> of video ({pages.length} {pages.length > 1 ? 'pages' : 'page'}), with all animations and transitions.
                </p>
                <p>
                  {engine === null ? (
                    <>Checking what this browser supports…</>
                  ) : engine.engine === 'webcodecs' ? (
                    <>File: <strong>{makesMp4 ? 'MP4' : 'WebM'}</strong>, created on this device</>
                  ) : engine.engine === 'mediarecorder' && videoFormat ? (
                    <>
                      File: <strong>{videoFormat.label}</strong>
                      {engine.reason.includes('page audio') ? (
                        <>, with sound</>
                      ) : videoFormat.extension === 'webm' ? (
                        <> (this browser can't create MP4)</>
                      ) : null}
                      , created on this device
                    </>
                  ) : (
                    <span className="text-red-500">This browser can't create video. Try Chrome or Edge.</span>
                  )}
                </p>
                {pagesHaveAutoplayVideo(pages) ? (
                  <p>Autoplaying videos are included in motion. Other videos stay a still frame.</p>
                ) : null}
              </div>
            ) : (
              <>
            <div className="grid grid-cols-3 gap-2">
              {SCALES.map((s) => (
                <button
                  key={s.id}
                  onClick={() => setScale(s.id)}
                  className={cn(
                    'rounded-[2px] border p-3 text-center transition-all',
                    scale === s.id ? 'border-(--accent) bg-(--ink-700)' : 'border-white/10 hover:border-white/30'
                  )}
                >
                  <div className="font-bold text-sm">{s.label}</div>
                  <div className="text-[11px] text-muted-foreground mt-0.5">{s.hint}</div>
                </button>
              ))}
            </div>
            <p className="text-[11px] text-muted-foreground mt-2">
              {estWidth} × {estHeight} px per file
            </p>
            {supports.quality && (
              <div className="mt-3">
                <p className="text-[11px] text-muted-foreground mb-1.5">
                  File size
                </p>
                <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="File size">
                  {QUALITY_PRESETS.map((p) => {
                    const q = presetFor(format, p.id)
                    return (
                      <button
                        key={p.id}
                        role="radio"
                        aria-checked={qualityPreset === p.id}
                        onClick={() => setQualityPreset(p.id)}
                        className={cn(
                          'rounded-[2px] border p-2.5 text-center transition-all',
                          qualityPreset === p.id ? 'border-(--accent) bg-(--ink-700)' : 'border-white/10 hover:border-white/30',
                        )}
                      >
                        <div className="font-bold text-sm">{p.label}</div>
                        <div className="text-[11px] text-muted-foreground mt-0.5">
                          {p.hint} · {formatEstimate(estimateRasterBytes({ format, width: estWidth, height: estHeight, quality: q }))}
                        </div>
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
            </>
            )}
            {format === 'jpg' ? (
              <p className="text-[11px] text-muted-foreground mt-2">
                JPG doesn't support transparency: the background is always included.
              </p>
            ) : supports.alpha ? (
              <label className="mt-3 flex items-center justify-between rounded-[2px] border border-white/10 px-4 py-3 cursor-pointer">
                <span className="text-sm font-medium">
                  Transparent background
                  <span className="block text-[11px] text-muted-foreground font-normal">
                    Leaves out the page background, handy for logos
                  </span>
                </span>
                <input
                  type="checkbox"
                  checked={transparentBg}
                  onChange={(e) => setTransparentBg(e.target.checked)}
                  className="accent-(--accent) h-4 w-4"
                />
              </label>
            ) : null}
          </div>

          {pages.length > 1 && format !== 'mp4' && format !== 'gif' && (
            <fieldset className="space-y-2">
              <legend className="text-xs font-semibold text-muted-foreground mb-2">Pages</legend>
              <div className="grid grid-cols-3 gap-2">
                {(['all', 'current', 'range'] as const).map((w) => (
                  <button key={w} type="button" aria-pressed={pageScope === w} onClick={() => setPageScope(w)} className={cn('rounded-[2px] border h-10 text-[13px] font-medium', pageScope === w ? 'border-(--accent) bg-(--ink-700)' : 'border-white/10 hover:border-white/30')}>
                    {w === 'all' ? `All ${pages.length}` : w === 'current' ? 'Current' : 'Custom'}
                  </button>
                ))}
              </div>
              {pageScope === 'range' && (
                <input value={pageRange} onChange={(e) => setPageRange(e.target.value)} placeholder="For example 1-3, 5" aria-label="Which pages" className="w-full h-10 rounded-[2px] border border-white/15 !bg-(--ink-700) !px-3 text-[13px]" />
              )}
              {pageScope === 'range' && pageRange && !selectedPages && <p className="text-[12px] text-(--fail)">Use page numbers from 1 to {pages.length}.</p>}
              {pageCount > 1 && format !== 'pdf' && format !== 'pptx' && <p className="text-[11px] text-muted-foreground">On a computer you'll get one zip with {pageCount} files.</p>}
            </fieldset>
          )}
        </div>

        {busy && progress !== null && (
          <div className="space-y-2">
            <Progress value={progress} className="h-2" />
            <p className="text-[11px] text-muted-foreground text-center">{progressLabel}</p>
          </div>
        )}

        {ready ? (
          <DialogFooter className="flex-row gap-2">
            <Button variant="outline" className="h-11 flex-1" onClick={() => {
              void (async () => {
                const out = ready.length > 1 ? await zip(ready, base) : ready[0]
                download(out, out.name)
                closeReady()
              })()
            }}>Save as file</Button>
            <Button className="btn-cv h-11 flex-1" onClick={() => void shareFiles(ready).then((ok) => { if (ok) closeReady() }).catch(() => toast({ title: "Couldn't share", description: 'Choose Save as file instead.', variant: 'destructive' }))}>
              <Share2 size={15} /> Share or save
            </Button>
          </DialogFooter>
        ) : (
          <DialogFooter>
            <Button variant="outline" className="h-11" onClick={() => onOpenChange(false)} disabled={busy}>Cancel</Button>
            <Button className="btn-cv h-11 gap-2 px-6" onClick={() => void run()} disabled={busy || (format === 'gif' ? gifError !== null : format !== 'mp4' && !pageCount)}>
              {busy ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}
              {busy ? 'Working…' : `Create ${FORMATS.find((f) => f.id === format)?.label}`}
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  )
}
