import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, MonitorUp, NotebookPen, Maximize2, Pause, Play, RotateCcw, X } from 'lucide-react'
import type { PageData } from '@/lib/types'
import { pageHoldDuration } from '@/lib/animations'
import { pageSize } from '@/lib/editor-utils'
import { ensureDocumentFonts } from '@/lib/fonts/loader'
import { lazyComponent } from '@/lib/lazyComponent'
import { cn } from '@/lib/utils'

const PreviewStage = lazyComponent(() => import('./canvas/preview-stage'))

/** The channel between the presenter's screen and the audience screen. */
const channelName = (id: string) => `easel-presentation-${id}`
type Message = { type: 'position'; index: number } | { type: 'hello' } | { type: 'end' }

const formatClock = (ms: number) => {
  const s = Math.floor(ms / 1000)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

function exitClass(kind: string | undefined, direction = 'left'): string {
  if (kind === 'fade') return 'opacity-0'
  if (kind === 'morph') return 'opacity-0 scale-110'
  if (kind !== 'slide') return 'opacity-0'
  return { left: '-translate-x-full', right: 'translate-x-full', up: '-translate-y-full', down: 'translate-y-full' }[direction] ?? '-translate-x-full'
}

interface PresentationProps {
  id: string
  name: string
  pages: PageData[]
  width: number
  height: number
  start?: number
  onClose: () => void
  /** Without this callback the notes are read-only. */
  onNoteChange?: (pageId: string, text: string) => void
  /** Audience screen: no controls, follows the other window. */
  audience?: boolean
}

/**
 * Present mode. One screen for everything: just the slides, or with notes, the
 * next slide and a timer alongside. With a second display, "Audience screen"
 * opens a separate window that follows along.
 */
export function Presentation({ id, name, pages, width, height, start = 0, onClose, onNoteChange, audience }: PresentationProps) {
  const [index, setIndex] = useState(start)
  const [previous, setPrevious] = useState<{ index: number; leaving: boolean } | null>(null)
  const [showNotes, setShowNotes] = useState(false)
  const [controlsVisible, setControlsVisible] = useState(true)
  const [playing, setPlaying] = useState(false)
  const [startedAt, setStartedAt] = useState(() => Date.now())
  const [now, setNow] = useState(() => Date.now())
  const channel = useRef<BroadcastChannel | null>(null)
  const root = useRef<HTMLDivElement>(null)

  const i = Math.max(0, Math.min(index, pages.length - 1))
  const page = pages[i]
  const next = pages[i + 1]
  const indexRef = useRef(i)
  useEffect(() => { indexRef.current = i }, [i])

  const goTo = useCallback((target: number) => {
    const from = indexRef.current
    const to = Math.max(0, Math.min(target, pages.length - 1))
    if (to === from) return
    const transition = pages[to]?.transition
    indexRef.current = to
    setIndex(to)
    if (transition && transition.kind !== 'none') {
      setPrevious({ index: from, leaving: false })
      requestAnimationFrame(() => requestAnimationFrame(() => setPrevious((v) => (v ? { ...v, leaving: true } : v))))
    } else setPrevious(null)
    channel.current?.postMessage({ type: 'position', index: to } satisfies Message)
  }, [pages])

  const duration = Math.round((page?.transition?.duration ?? 0.7) * 1000)
  useEffect(() => {
    if (!previous?.leaving) return
    const t = setTimeout(() => setPrevious(null), duration)
    return () => clearTimeout(t)
  }, [previous, duration])

  useEffect(() => { void ensureDocumentFonts(pages) }, [pages])

  // Keep audience and presenter in sync.
  useEffect(() => {
    if (!id || typeof BroadcastChannel === 'undefined') return
    const ch = new BroadcastChannel(channelName(id))
    channel.current = ch
    ch.onmessage = (e: MessageEvent<Message>) => {
      if (audience && e.data.type === 'position') goTo(e.data.index)
      if (audience && e.data.type === 'end') window.close()
      if (!audience && e.data.type === 'hello') ch.postMessage({ type: 'position', index: indexRef.current } satisfies Message)
    }
    if (audience) ch.postMessage({ type: 'hello' } satisfies Message)
    return () => {
      if (!audience) ch.postMessage({ type: 'end' } satisfies Message)
      channel.current = null
      ch.close()
    }
  }, [id, audience, goTo])

  // Keep the screen awake while presenting.
  useEffect(() => {
    let lock: WakeLockSentinel | null = null
    let done = false
    const request = () => {
      if (document.visibilityState === 'visible') {
        void navigator.wakeLock?.request('screen').then((s) => { if (done) void s.release(); else lock = s }).catch(() => undefined)
      }
    }
    request()
    document.addEventListener('visibilitychange', request)
    return () => { done = true; document.removeEventListener('visibilitychange', request); void lock?.release().catch(() => undefined) }
  }, [])

  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen()
    // iPhones don't support this; there the slide already fills the window.
    else void root.current?.requestFullscreen?.().catch(() => undefined)
  }, [])

  const close = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined)
    onClose()
  }, [onClose])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'TEXTAREA') {
        if (e.key === 'Escape') (e.target as HTMLElement).blur()
        e.stopPropagation()
        return
      }
      const k = e.key
      if (k === 'ArrowRight' || k === 'ArrowDown' || k === 'PageDown' || k === ' ' || k === 'Enter') goTo(indexRef.current + 1)
      else if (k === 'ArrowLeft' || k === 'ArrowUp' || k === 'PageUp') goTo(indexRef.current - 1)
      else if (k === 'Home') goTo(0)
      else if (k === 'End') goTo(pages.length - 1)
      else if (k === 'f') toggleFullscreen()
      else if (k === 'n') setShowNotes((v) => !v)
      else if (k === 'Escape') close()
      else return
      // The editor underneath also listens for arrows and Delete.
      e.preventDefault()
      e.stopPropagation()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [goTo, toggleFullscreen, close, pages.length])

  useEffect(() => {
    if (!showNotes) return
    const t = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(t)
  }, [showNotes])

  useEffect(() => {
    if (!playing || !page) return
    const t = setTimeout(() => goTo(i >= pages.length - 1 ? 0 : i + 1), pageHoldDuration(page) * 1000 + duration)
    return () => clearTimeout(t)
  }, [playing, page, i, pages.length, duration, goTo])

  // The controls fade out after three seconds so only the slide remains.
  const controlsTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const showControls = useCallback(() => {
    setControlsVisible(true)
    if (controlsTimer.current) clearTimeout(controlsTimer.current)
    controlsTimer.current = setTimeout(() => setControlsVisible(false), 3000)
  }, [])
  useEffect(() => { showControls(); return () => { if (controlsTimer.current) clearTimeout(controlsTimer.current) } }, [showControls])

  const touchStart = useRef<{ x: number; y: number } | null>(null)
  const size = useMemo(() => pageSize(page, width, height), [page, width, height])
  const btn = 'h-11 min-w-11 px-2.5 rounded-[2px] flex items-center justify-center gap-2 text-[13px] font-semibold text-white/85 hover:bg-white/15 hover:text-white disabled:opacity-30'
  const visible = (controlsVisible || showNotes) && !audience

  if (!page) return null
  return (
    <div
      ref={root}
      className={cn('cv fixed inset-0 z-[100] bg-black flex flex-col', !visible && 'cursor-none')}
      role="dialog" aria-label={`Presentation ${name}`}
      onPointerMove={(e) => { if (e.pointerType === 'mouse') showControls() }}
    >
      <div className={cn('flex-1 min-h-0 flex', showNotes && 'flex-col md:flex-row')}>
        <div
          className="flex-1 min-w-0 min-h-0 relative overflow-hidden touch-none select-none"
          onPointerDown={(e) => { touchStart.current = { x: e.clientX, y: e.clientY } }}
          onPointerUp={(e) => {
            const from = touchStart.current
            touchStart.current = null
            if (!from || audience) return
            const dx = e.clientX - from.x
            if (Math.abs(dx) > 50) { goTo(i + (dx < 0 ? 1 : -1)); return }
            if (Math.abs(dx) > 10 || Math.abs(e.clientY - from.y) > 10) return
            const rect = e.currentTarget.getBoundingClientRect()
            const fraction = (e.clientX - rect.left) / rect.width
            // Left goes back, middle shows the controls, right goes forward. With a mouse, any click right of the left quarter goes forward.
            if (fraction < 0.25) goTo(i - 1)
            else if (e.pointerType === 'mouse' || fraction > 0.6) goTo(i + 1)
            else showControls()
          }}
        >
          <div key={page.id} className="absolute inset-0">
            <PreviewStage page={page} designWidth={width} designHeight={height} animated playKey={i} />
          </div>
          {previous && pages[previous.index] && (
            <div
              key={`out-${previous.index}`}
              className={cn('absolute inset-0 transition-all ease-in-out', previous.leaving && exitClass(page.transition?.kind, page.transition?.direction))}
              style={{ transitionDuration: `${duration}ms` }}
            >
              <PreviewStage page={pages[previous.index]} designWidth={width} designHeight={height} animated={false} />
            </div>
          )}
        </div>

        {showNotes && !audience && (
          <aside className="h-[42%] md:h-auto md:w-[340px] shrink-0 border-t md:border-t-0 md:border-l border-white/10 flex flex-col bg-(--ink-900)">
            <div className="flex items-center gap-2 px-4 h-11 border-b border-white/10 text-[13px]">
              <span className="font-semibold tabular-nums">{formatClock(now - startedAt)}</span>
              <button className="text-white/50 hover:text-white h-11 w-11 flex items-center justify-center" onClick={() => { setStartedAt(Date.now()); setNow(Date.now()) }} aria-label="Reset timer">
                <RotateCcw size={13} />
              </button>
              <span className="ml-auto text-white/50">Slide {i + 1} of {pages.length}</span>
            </div>
            <textarea
              value={page.notes ?? ''}
              onChange={(e) => onNoteChange?.(page.id, e.target.value)}
              readOnly={!onNoteChange}
              placeholder={onNoteChange ? 'Notes for this slide' : 'No notes for this slide'}
              aria-label="Notes"
              className="flex-1 min-h-0 resize-none bg-transparent !p-4 text-[16px] leading-relaxed text-white/90 placeholder:text-white/35 outline-none"
            />
            {next && (
              <button className="hidden md:block p-3 border-t border-white/10 text-left" onClick={() => goTo(i + 1)}>
                <span className="block text-[12px] text-white/50 mb-2">Up next</span>
                <span className="block w-full" style={{ aspectRatio: `${size.width} / ${size.height}`, maxHeight: 220 }}>
                  <PreviewStage page={next} designWidth={width} designHeight={height} animated={false} />
                </span>
              </button>
            )}
          </aside>
        )}
      </div>

      <div
        className={cn(
          'absolute md:static inset-x-0 bottom-0 flex items-center justify-center gap-1 px-2 py-1 bg-(--ink-900)/95 border-t border-white/10 transition-opacity pb-[max(4px,env(safe-area-inset-bottom))]',
          showNotes ? 'static' : 'md:absolute',
          visible ? 'opacity-100' : 'opacity-0 pointer-events-none',
        )}
      >
        <button className={btn} onClick={() => goTo(i - 1)} disabled={i === 0} aria-label="Previous slide"><ChevronLeft size={20} /></button>
        <span className="text-[13px] tabular-nums text-white/70 min-w-14 text-center">{i + 1} / {pages.length}</span>
        <button className={btn} onClick={() => goTo(i + 1)} disabled={i === pages.length - 1} aria-label="Next slide"><ChevronRight size={20} /></button>
        <span className="w-px h-5 bg-white/15 mx-1" />
        <button className={cn(btn, playing && 'bg-white/15')} onClick={() => setPlaying((v) => !v)} aria-label={playing ? 'Stop autoplay' : 'Autoplay'} aria-pressed={playing}>
          {playing ? <Pause size={17} /> : <Play size={17} />}
        </button>
        <button className={cn(btn, showNotes && 'bg-white/15')} onClick={() => setShowNotes((v) => !v)} aria-label="Notes" aria-pressed={showNotes}>
          <NotebookPen size={17} /> <span className="hidden md:inline">Notes</span>
        </button>
        <button
          className={cn(btn, 'hidden md:flex')}
          onClick={() => { window.open(`/present/${id}?audience=1`, `audience-${id}`, 'popup,width=1280,height=720'); setShowNotes(true) }}
          title="Drag this window to your second display and click it to go fullscreen"
        >
          <MonitorUp size={17} /> Audience screen
        </button>
        <button className={btn} onClick={toggleFullscreen} aria-label="Fullscreen"><Maximize2 size={17} /></button>
        <button className={btn} onClick={close} aria-label="Stop presenting"><X size={19} /></button>
      </div>
      {audience && <button className="absolute inset-0" onClick={toggleFullscreen} aria-label="Fullscreen" />}
    </div>
  )
}
