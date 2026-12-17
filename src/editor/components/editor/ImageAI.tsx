import { useCallback, useEffect, useRef, useState } from 'react'
import { Eraser, Loader2, Sparkles, Brush, Maximize2 } from 'lucide-react'
import { useEditorStore } from '@/store/editor-store'
import type { ImageElement } from '@/lib/types'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { toast } from '@/hooks/use-toast'

/** Normalise an element src into something the AI service can consume:
 *  data URLs pass through; everything else is
 *  fetched and converted to a data URL, so canvas reads never taint.
 *  v0.26: a 20 s timeout replaces the old unbounded fetch — a stalled
 *  remote (or a CSP/CORS block) now surfaces an error toast instead of
 *  hanging the tool at "Decoding image…" forever. */
async function toSendableImage(src: string): Promise<string> {
  if (src.startsWith('data:')) return src
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 20_000)
  try {
    const res = await fetch(src, { signal: ctrl.signal })
    if (!res.ok) throw new Error("Couldn't load the image")
    const blob = await res.blob()
    return await new Promise<string>((resolve, reject) => {
      const fr = new FileReader()
      fr.onload = () => resolve(String(fr.result))
      fr.onerror = () => reject(new Error("Couldn't read the image"))
      fr.readAsDataURL(blob)
    })
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('Loading the image is taking too long. Check your connection and try again.')
    }
    throw err
  } finally {
    clearTimeout(timer)
  }
}

/** v0.26: decode with a hard timeout. `new Image()` + onload can hang
 *  indefinitely on corrupted/oversized remote sources (the brush eraser
 *  used to sit at "Decoding image…" forever); this always settles. */
function loadImage(src: string, timeoutMs = 15_000): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new window.Image()
    const timer = setTimeout(() => {
      img.src = ''
      reject(new Error('Opening the image is taking too long. Try a different image.'))
    }, timeoutMs)
    img.onload = () => {
      clearTimeout(timer)
      resolve(img)
    }
    img.onerror = () => {
      clearTimeout(timer)
      reject(new Error("This image can't be edited. Upload it again and retry."))
    }
    img.src = src
  })
}

const btnBase =
  'cv-tbtn gap-1 !px-2.5 disabled:opacity-60'

/** Blob → dataURL */
function blobToDataURL(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const fr = new FileReader()
    fr.onload = () => resolve(String(fr.result))
    fr.onerror = () => reject(new Error("Couldn't read the result"))
    fr.readAsDataURL(blob)
  })
}

/** natural pixel size of a dataURL image */
function imageSize(dataUrl: string): Promise<{ w: number; h: number }> {
  return new Promise((resolve) => {
    const img = new window.Image()
    img.onload = () => resolve({ w: img.naturalWidth || 1024, h: img.naturalHeight || 1024 })
    img.onerror = () => resolve({ w: 1024, h: 1024 })
    img.src = dataUrl
  })
}

/** Shown when the optional background-removal package isn't installed. */
const BG_REMOVAL_MISSING =
  'Background removal needs the optional @imgly/background-removal package (AGPL-3.0 licensed). Install it to enable this feature.'

/** Remove the background entirely on this device. The first run downloads a
 *  model (about 40 MB); after that it's cached. Requires the optional
 *  `@imgly/background-removal` package (AGPL-3.0). */
export function BgRemoverPopover({ el }: { el: ImageElement }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [phase, setPhase] = useState<'idle' | 'model' | 'removing'>('idle')
  const [progress, setProgress] = useState(0)
  const [unavailable, setUnavailable] = useState(false)

  /** The on-device path — ONNX segmentation cut-out. v0.26: real progress
   *  (model download % / compute phases) instead of a frozen "Loading…" —
   *  the first use downloads ~40 MB, and users need to see it moving. */
  type RemoveBackground = (
    image: Blob,
    config: { output?: { format?: string }; progress?: (key: string, current: number, total: number) => void },
  ) => Promise<Blob>
  const runDevice = async () => {
    const update = useEditorStore.getState().updateElements
    setPhase('model')
    setProgress(0)
    let removeBackground: RemoveBackground
    try {
      ;({ removeBackground } = (await import('@imgly/background-removal')) as { removeBackground: RemoveBackground })
    } catch {
      setUnavailable(true)
      throw new Error(BG_REMOVAL_MISSING)
    }
    const sendable = await toSendableImage(el.src)
    const blob = await (await fetch(sendable)).blob()
    setPhase('removing')
    const result = await removeBackground(blob, {
      output: { format: 'image/png' },
      progress: (key, current, total) => {
        if (key.startsWith('fetch:')) {
          setPhase('model')
          if (total > 0) setProgress(Math.round((current / total) * 100))
        } else if (key.startsWith('compute:')) {
          setPhase('removing')
          setProgress(Math.round((current / Math.max(1, total)) * 100))
        }
      },
    })
    setProgress(100)
    const dataUrl = await blobToDataURL(result)
    const dims = await imageSize(dataUrl)
    const newHeight = Math.max(4, Math.round(el.width * (dims.h / Math.max(1, dims.w))))
    update([el.id], {
      src: dataUrl,
      naturalWidth: dims.w,
      naturalHeight: dims.h,
      height: newHeight,
    })
    return dims
  }

  const run = async () => {
    if (busy) return
    setBusy(true)
    try {
      await runDevice()
      toast({ title: 'Background removed' })
      setOpen(false)
    } catch (e) {
      toast({
        title: 'Remove background',
        description: e instanceof Error ? e.message : "Couldn't remove the background. Please try again.",
        variant: 'destructive',
      })
    } finally {
      setBusy(false)
      setPhase('idle')
    }
  }

  const label = busy ? (phase === 'model' ? 'Loading model…' : 'Working…') : 'Remove background'
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button className={btnBase} data-active={open} disabled={busy} title="Remove the image background" aria-label="Remove background">
          {busy ? <Loader2 size={14} className="animate-spin" /> : <Eraser size={14} />}
          <span className="text-[12px] hidden lg:inline">{label}</span>
        </button>
      </PopoverTrigger>
      <PopoverContent align="center" side="bottom" className="w-[300px] rounded-[2px] bg-(--ink-700) border-white/10 text-white p-3.5">
        <div className="text-[13px] font-bold mb-1 flex items-center gap-1.5">
          <Eraser size={13} className="text-(--text-dim)" /> Remove background
        </div>
        <p className="text-[11px] text-white/55 mb-2.5 leading-snug">
          Keeps the subject and removes the background. Your image never leaves this device.
        </p>
        {unavailable && (
          <p className="text-[11px] text-(--fail) mb-2.5 leading-snug" role="alert" data-testid="bg-remover-unavailable">
            {BG_REMOVAL_MISSING}
          </p>
        )}
        {/* v0.26: live progress for the local engine (model download / compute) */}
        {busy && (
          <div className="mb-2.5" data-testid="bg-remover-progress">
            <div className="h-1.5 rounded-[2px] bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-[2px] bg-(--accent) transition-[width] duration-300"
                style={{ width: `${progress}%` }}
              />
            </div>
            <div className="mt-1 text-[10px] text-white/50">
              {phase === 'model' ? `Downloading model, ${progress}% (first time only, about 40 MB)` : `Removing background, ${progress}%`}
            </div>
          </div>
        )}
        <Button className="btn-cv w-full h-9 text-[12px]" onClick={() => void run()} disabled={busy}>
          {busy ? <Loader2 size={13} className="animate-spin" /> : 'Remove background'}
        </Button>
      </PopoverContent>
    </Popover>
  )
}

/** ── v0.26: "Auto adjust" — instant, local histogram auto-correction ──
 *  Canva's one-click "Auto" in the Adjust panel. Pure pixel math on a
 *  downscaled sample (fast on any image, no provider, no model): a
 *  percentile stretch on the luma histogram + gentle saturation lift.
 *  Writes ordinary brightness/contrast/saturation element props, so it
 *  stays undoable, animatable and export-safe like a manual adjust. */
export function AutoAdjustButton({ el, ids }: { el: ImageElement; ids: string[] }) {
  const [busy, setBusy] = useState(false)
  const run = async () => {
    if (busy) return
    setBusy(true)
    try {
      const sendable = await toSendableImage(el.src)
      const img = await loadImage(sendable)
      // sample at most ~200px on the long edge — enough for a histogram
      const s = Math.min(1, 200 / Math.max(img.naturalWidth, img.naturalHeight))
      const w = Math.max(2, Math.round(img.naturalWidth * s))
      const h = Math.max(2, Math.round(img.naturalHeight * s))
      const c = document.createElement('canvas')
      c.width = w
      c.height = h
      const ctx = c.getContext('2d', { willReadFrequently: true })
      if (!ctx) throw new Error("This browser can't edit the image")
      ctx.drawImage(img, 0, 0, w, h)
      const data = ctx.getImageData(0, 0, w, h).data
      // luma histogram + saturation stats
      const hist = new Array<number>(256).fill(0)
      let satSum = 0
      let n = 0
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i]
        const g = data[i + 1]
        const b = data[i + 2]
        const luma = Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b)
        hist[luma]++
        const mx = Math.max(r, g, b)
        const mn = Math.min(r, g, b)
        if (mx > 0) satSum += (mx - mn) / mx
        n++
      }
      // 1st/99th percentile stretch → brightness/contrast in the element's
      // -100..100 scale (0.5% clip on each end, like photo editors)
      const loTarget = n * 0.005
      const hiTarget = n * 0.995
      let acc = 0
      let lo = 0
      let hi = 255
      for (let v = 0; v < 256; v++) {
        acc += hist[v]
        if (acc <= loTarget) lo = v
        if (acc <= hiTarget) hi = v
      }
      // map [lo, hi] → [0, 255]: brightness shifts the midpoint, contrast
      // scales the span — both clamped to the panel's -100..100 range
      const mid = (lo + hi) / 2
      const brightness = Math.round(Math.max(-100, Math.min(100, ((128 - mid) / 128) * 60)))
      const span = Math.max(16, hi - lo)
      const contrast = Math.round(Math.max(-100, Math.min(100, ((255 / span - 1) * 100) / 1.6)))
      const avgSat = n > 0 ? satSum / n : 0
      const saturation = Math.round(Math.max(0, Math.min(100, (0.32 - avgSat) * 160)))
      const update = useEditorStore.getState().updateElements
      update(ids, { brightness, contrast, saturation })
      toast({
        title: 'Image enhanced',
        description: `Brightness ${brightness >= 0 ? '+' : ''}${brightness}, contrast ${contrast >= 0 ? '+' : ''}${contrast}, saturation ${saturation >= 0 ? '+' : ''}${saturation}.`,
      })
    } catch (e) {
      toast({
        title: 'Auto adjust',
        description: e instanceof Error ? e.message : "Couldn't analyze this image.",
        variant: 'destructive',
      })
    } finally {
      setBusy(false)
    }
  }
  return (
    <button
      className={btnBase}
      onClick={() => void run()}
      disabled={busy}
      title="Automatically improve brightness, contrast and color"
      aria-label="Auto adjust image"
      data-testid="auto-adjust-button"
    >
      {busy ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
      <span className="text-[12px] hidden lg:inline">{busy ? 'Working…' : 'Auto'}</span>
    </button>
  )
}

/** Raster bytes → ImageData. TS's ImageData ctor wants
 *  Uint8ClampedArray<ArrayBuffer>; a fresh copy satisfies it on every
 *  TS version (and costs nothing next to the resample itself). */
function toImageData(data: Uint8ClampedArray, w: number, h: number): ImageData {
  const copy = new Uint8ClampedArray(data.byteLength)
  copy.set(data)
  return new ImageData(copy, w, h)
}

/**
 * Deterministic Lanczos resize of a dataURL image to exact target
 * dimensions (both engines' final sizing step — v0.22).
 */
async function lanczosTo(dataUrl: string, targetW: number, targetH: number): Promise<{ dataUrl: string; width: number; height: number }> {
  const { lanczosResize } = await import('@/lib/upscale')
  const img = await loadImage(dataUrl)
  const w = img.naturalWidth
  const h = img.naturalHeight
  if (w === targetW && h === targetH) return { dataUrl, width: w, height: h }
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error("This browser can't edit the image")
  ctx.drawImage(img, 0, 0)
  const inData = ctx.getImageData(0, 0, w, h)
  const out = lanczosResize({ data: inData.data, width: w, height: h }, targetW, targetH)
  canvas.width = out.width
  canvas.height = out.height
  ctx.putImageData(toImageData(out.data, out.width, out.height), 0, 0)
  return { dataUrl: canvas.toDataURL('image/png'), width: out.width, height: out.height }
}

/** Upscale an image (Lanczos-3) on this device. Useful for print work that's
 *  slightly short on pixels; it doesn't add detail that wasn't there. */
export function UpscaleButton({ el }: { el: ImageElement }) {
  const [busy, setBusy] = useState(false)
  const [factor, setFactor] = useState<2 | 4>(2)
  const [open, setOpen] = useState(false)

  const run = async () => {
    if (busy) return
    setBusy(true)
    const update = useEditorStore.getState().updateElements
    try {
      const { factorFor } = await import('@/lib/upscale')
      const sendable = await toSendableImage(el.src)
      const img = await loadImage(sendable)
      const src = { width: img.naturalWidth, height: img.naturalHeight }
      const f = factorFor(src.width, src.height, factor)
      if (f === 1) {
        toast({
          title: 'Upscale',
          description: `This image is already as large as it can be (${src.width} × ${src.height} px).`,
        })
        return
      }
      const out = await lanczosTo(sendable, Math.min(8192, src.width * f), Math.min(8192, src.height * f))
      update([el.id], {
        src: out.dataUrl,
        naturalWidth: out.width,
        naturalHeight: out.height,
        height: Math.max(4, Math.round(el.width * (out.height / Math.max(1, out.width)))),
      })
      toast({ title: `Upscaled to ${out.width} × ${out.height} px` })
      setOpen(false)
    } catch (e) {
      toast({
        title: 'Upscale',
        description: e instanceof Error ? e.message : "Couldn't upscale this image.",
        variant: 'destructive',
      })
    } finally {
      setBusy(false)
    }
  }

  const target = `${Math.min(8192, el.naturalWidth * factor)}×${Math.min(8192, el.naturalHeight * factor)}`
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button className={btnBase} data-active={open} title="Upscale this image sharply" aria-label="Upscale image">
          <Maximize2 size={14} />
          <span className="text-[12px] hidden lg:inline">Upscale</span>
        </button>
      </PopoverTrigger>
      <PopoverContent align="center" side="bottom" className="w-[300px] rounded-[2px] bg-(--ink-700) border-white/10 text-white p-3.5">
        <div className="text-[13px] font-bold mb-1 flex items-center gap-1.5">
          <Maximize2 size={13} className="text-(--text-dim)" /> Upscale
        </div>
        <p className="text-[11px] text-white/55 mb-2.5 leading-snug">
          Upscales to {target}px. Currently {el.naturalWidth}×{el.naturalHeight}px.
        </p>
        <div className="flex gap-1.5 mb-2.5">
          {([2, 4] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFactor(f)}
              className={`flex-1 h-9 rounded-[2px] text-[12px] font-semibold border transition-colors ${
                factor === f ? 'bg-(--accent) text-(--ink-900) border-(--accent)' : 'bg-white/5 border-white/10 text-white/80 hover:bg-white/10'
              }`}
              aria-pressed={factor === f}
            >
              {f}× → {Math.min(8192, el.naturalWidth * f)}px
            </button>
          ))}
        </div>
        <Button className="btn-cv w-full h-9 text-[12px]" onClick={() => void run()} disabled={busy}>
          {busy ? <Loader2 size={13} className="animate-spin" /> : `Upscale to ${target}`}
        </Button>
      </PopoverContent>
    </Popover>
  )
}

/** Canva-style "Brush eraser" — paint over unwanted objects; the region
 *  is reconstructed from its surroundings (local pyramid-diffusion
 *  inpainting — no model download, no provider, works offline). */
export function BrushEraserDialog({ el }: { el: ImageElement }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [brush, setBrush] = useState(36)
  const [painted, setPainted] = useState(false)
  const baseRef = useRef<HTMLCanvasElement | null>(null)
  const maskRef = useRef<HTMLCanvasElement | null>(null)
  const wrapRef = useRef<HTMLDivElement | null>(null)
  const painting = useRef(false)
  const lastPt = useRef<{ x: number; y: number } | null>(null)
  /** display geometry, set when the image decodes */
  const [disp, setDisp] = useState<{ w: number; h: number } | null>(null)
  /** v0.26: surface decode failures instead of sitting on the hint forever */
  const [decodeError, setDecodeError] = useState<string | null>(null)

  // (re)draw the base image whenever the dialog opens / element changes
  useEffect(() => {
    if (!open || !baseRef.current || !maskRef.current) return
    let cancelled = false
    setPainted(false)
    setDecodeError(null)
    ;(async () => {
      try {
        const sendable = await toSendableImage(el.src)
        const img = await loadImage(sendable)
        if (cancelled) return
        // fit inside ~62vh / 640px while preserving the aspect ratio
        const maxW = 640
        const maxH = Math.round(window.innerHeight * 0.62)
        const s = Math.min(maxW / img.naturalWidth, maxH / img.naturalHeight, 1)
        const w = Math.max(80, Math.round(img.naturalWidth * s))
        const h = Math.max(80, Math.round(img.naturalHeight * s))
        setDisp({ w, h })
        const base = baseRef.current!
        const mask = maskRef.current!
        base.width = w
        base.height = h
        mask.width = w
        mask.height = h
        const bctx = base.getContext('2d')
        const mctx = mask.getContext('2d')
        if (!bctx || !mctx) return
        bctx.clearRect(0, 0, w, h)
        bctx.drawImage(img, 0, 0, w, h)
        mctx.clearRect(0, 0, w, h)
      } catch (err) {
        /* decode failure → show the reason, not an eternal hint */
        if (!cancelled) setDecodeError(err instanceof Error ? err.message : "Couldn't open the image.")
      }
    })()
    return () => {
      cancelled = true
    }
  }, [open, el.src])

  const drawMaskStroke = useCallback(
    (x: number, y: number) => {
      const mask = maskRef.current
      if (!mask) return
      const ctx = mask.getContext('2d')
      if (!ctx) return
      ctx.fillStyle = 'rgba(255,0,128,0.85)'
      const r = brush / 2
      // full-opacity stroke: keep painting round dots along the move path
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.fill()
      const lp = lastPt.current
      if (lp) {
        // interpolate between events so fast strokes stay continuous
        const d = Math.hypot(x - lp.x, y - lp.y)
        const steps = Math.max(1, Math.floor(d / (r * 0.5)))
        for (let i = 1; i < steps; i++) {
          const ix = lp.x + ((x - lp.x) * i) / steps
          const iy = lp.y + ((y - lp.y) * i) / steps
          ctx.beginPath()
          ctx.arc(ix, iy, r, 0, Math.PI * 2)
          ctx.fill()
        }
      }
      lastPt.current = { x, y }
      setPainted(true)
    },
    [brush],
  )

  const pointerPos = (e: React.PointerEvent): { x: number; y: number } | null => {
    const mask = maskRef.current
    if (!mask) return null
    const rect = mask.getBoundingClientRect()
    return {
      x: ((e.clientX - rect.left) / rect.width) * mask.width,
      y: ((e.clientY - rect.top) / rect.height) * mask.height,
    }
  }

  const clearMask = () => {
    const mask = maskRef.current
    const ctx = mask?.getContext('2d')
    if (mask && ctx) ctx.clearRect(0, 0, mask.width, mask.height)
    setPainted(false)
  }

  const run = async () => {
    if (busy || !painted || !disp) return
    setBusy(true)
    const update = useEditorStore.getState().updateElements
    try {
      const { inpaint } = await import('@/lib/inpaint')
      const sendable = await toSendableImage(el.src)
      const img = await loadImage(sendable)
      const w = img.naturalWidth
      const h = img.naturalHeight
      // decode the source at natural resolution
      const srcCanvas = document.createElement('canvas')
      srcCanvas.width = w
      srcCanvas.height = h
      const sctx = srcCanvas.getContext('2d', { willReadFrequently: true })
      if (!sctx) throw new Error("This browser can't edit the image")
      sctx.drawImage(img, 0, 0)
      const srcData = sctx.getImageData(0, 0, w, h)
      // scale the painted mask up to natural resolution
      const maskCanvas = document.createElement('canvas')
      maskCanvas.width = w
      maskCanvas.height = h
      const mctx = maskCanvas.getContext('2d', { willReadFrequently: true })
      if (!mctx) throw new Error("This browser can't edit the image")
      mctx.imageSmoothingEnabled = false
      mctx.drawImage(maskRef.current!, 0, 0, w, h)
      const maskData = mctx.getImageData(0, 0, w, h)
      // run the reconstruction on the main thread — hole sizes are
      // brush-scale, and the yields below keep the tab responsive
      await new Promise((r) => requestAnimationFrame(() => r(null)))
      const out = inpaint(
        { data: srcData.data, width: w, height: h },
        { data: maskData.data, width: w, height: h },
      )
      srcCanvas.width = w
      srcCanvas.height = h
      sctx.putImageData(toImageData(out.data, w, h), 0, 0)
      const dataUrl = srcCanvas.toDataURL('image/png')
      update([el.id], { src: dataUrl })
      toast({
        title: 'Erased',
        description: 'The area was filled in from its surroundings.',
      })
      setOpen(false)
    } catch (e) {
      toast({
        title: 'Magic eraser',
        description: e instanceof Error ? e.message : "Couldn't erase. Please try again.",
        variant: 'destructive',
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <button className={btnBase} onClick={() => setOpen(true)} title="Brush over something to make it disappear" aria-label="Magic eraser">
        <Brush size={14} />
        <span className="text-[12px] hidden lg:inline">Erase</span>
      </button>
      <DialogContent className="max-w-[720px] rounded-[2px] bg-(--ink-800) border-white/10 text-white">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-1.5 text-[15px]">
            <Brush size={15} className="text-(--text-dim)" /> Magic eraser
          </DialogTitle>
        </DialogHeader>
        <p className="text-[12px] text-white/55 -mt-1 mb-2 leading-snug">
          Brush over what should go, like a power outlet or a trash can. The area is filled in from its surroundings. Your image never leaves this device.
        </p>
        <div
          ref={wrapRef}
          className="relative mx-auto select-none touch-none rounded-[2px] overflow-hidden border border-white/10 bg-[repeating-conic-gradient(#20242c_0%_25%,#181b21_0%_50%)] bg-[length:16px_16px]"
          style={{ width: disp ? disp.w : undefined, height: disp ? disp.h : undefined, cursor: 'crosshair' }}
        >
          <canvas ref={baseRef} className="block max-w-full" />
          <canvas
            ref={maskRef}
            className="absolute inset-0 w-full h-full"
            style={{ cursor: 'crosshair' }}
            aria-label="Area to erase"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId)
              painting.current = true
              lastPt.current = null
              const p = pointerPos(e)
              if (p) drawMaskStroke(p.x, p.y)
            }}
            onPointerMove={(e) => {
              if (!painting.current) return
              const p = pointerPos(e)
              if (p) drawMaskStroke(p.x, p.y)
            }}
            onPointerUp={() => {
              painting.current = false
              lastPt.current = null
            }}
            onPointerCancel={() => {
              painting.current = false
              lastPt.current = null
            }}
          />
          {!disp && !decodeError && (
            <div className="flex items-center justify-center h-56 text-[12px] text-white/45">
              <Loader2 size={13} className="animate-spin mr-2" /> Opening image…
            </div>
          )}
          {decodeError && (
            <div className="flex flex-col items-center justify-center h-56 gap-2 text-[12px] text-(--fail) px-6 text-center" data-testid="brush-eraser-decode-error" role="alert">
              {decodeError}
              <button
                className="text-[11px] font-semibold text-white/70 hover:text-white underline underline-offset-2"
                onClick={() => {
                  // nudge the effect to re-run by toggling open off/on
                  setOpen(false)
                  setTimeout(() => setOpen(true), 60)
                }}
              >
                Try again
              </button>
            </div>
          )}
        </div>
        <div className="flex items-center gap-3 mt-1">
          <span className="text-[11px] text-white/55 shrink-0">Brush</span>
          <input
            type="range"
            min={8}
            max={120}
            value={brush}
            onChange={(e) => setBrush(Number(e.target.value))}
            className="flex-1 accent-(--accent)"
            aria-label="Brush size"
          />
          <span className="text-[11px] text-white/40 w-8 text-right">{brush}px</span>
          <button
            className="text-[11px] text-white/55 hover:text-white px-2 h-7 rounded-[2px] hover:bg-white/10"
            onClick={clearMask}
          >
            Clear
          </button>
        </div>
        <div className="flex justify-end gap-2 mt-1">
          <Button variant="ghost" className="h-9 text-[12px] text-white/70 hover:text-white" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button className="btn-cv h-9 px-4 text-[12px]" onClick={() => void run()} disabled={busy || !painted}>
            {busy ? <Loader2 size={13} className="animate-spin" /> : 'Erase'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

/** ── v0.19 (Wave 4): accessibility alt text ──────────────────── */

