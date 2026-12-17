import { useEffect, useMemo, useRef, useState } from 'react'
import { Shapes, Search, Globe, HardDriveDownload, Loader2 } from 'lucide-react'
import { searchIcons, type IconDef } from '@/lib/assets/icon-pack'
import { addIconPath, addSvgAsImage } from '../add-element'
import { AppHeader, type AppPanelProps } from './registry'
import { cn } from '@/lib/utils'

const PAGE_SIZE = 48

/** Iconify is public and needs no API key. `ref` looks like "mdi:camera". */
const iconSvgUrl = (ref: string, color: string) =>
  `https://api.iconify.design/${ref.replace(':', '/')}.svg?height=512&color=${encodeURIComponent(color)}`

/**
 * v0.17 (Wave 2): the icon library. Two sources:
 *  · Offline — 562 stroke icons bundled with the app (work without
 *    network); inserted as editable vector paths.
 *  · Online — the Iconify universe (200k+ icons) via the public Iconify API,
 *    inserted as image elements with full colour fidelity.
 */
export function IconsApp({ onClose }: AppPanelProps) {
  const [query, setQuery] = useState('')
  const [fill, setFill] = useState('#FF5A1F')
  const [source, setSource] = useState<'offline' | 'online'>('offline')
  const [shown, setShown] = useState(PAGE_SIZE)
  const [online, setOnline] = useState<string[]>([])
  const [onlineLoading, setOnlineLoading] = useState(false)
  const [onlineError, setOnlineError] = useState<string | null>(null)
  const abortRef = useRef<AbortController | null>(null)

  const offlineIcons = useMemo(() => searchIcons(query, 400), [query])

  // debounced online search
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const onQueryChange = (value: string) => {
    setQuery(value)
    setShown(PAGE_SIZE)
    if (source !== 'online') return
    if (searchTimer.current) clearTimeout(searchTimer.current)
    searchTimer.current = setTimeout(() => void searchOnline(value), 500)
  }

  const searchOnline = async (value: string) => {
    abortRef.current?.abort()
    const ctrl = new AbortController()
    abortRef.current = ctrl
    if (!value.trim()) {
      setOnline([])
      setOnlineError(null)
      return
    }
    setOnlineLoading(true)
    setOnlineError(null)
    try {
      const res = await fetch(`https://api.iconify.design/search?limit=96&query=${encodeURIComponent(value.trim())}`, { signal: ctrl.signal })
      if (!res.ok) throw new Error('search failed')
      const body = (await res.json()) as { icons?: string[] }
      setOnline(body.icons ?? [])
    } catch (err) {
      if ((err as Error).name === 'AbortError') return
      setOnlineError("Online search isn't available right now. The built-in icons still work.")
      setOnline([])
    } finally {
      if (abortRef.current === ctrl) setOnlineLoading(false)
    }
  }

  const insertOnline = async (ref: string) => {
    try {
      const res = await fetch(iconSvgUrl(ref, fill))
      if (!res.ok) throw new Error('fetch failed')
      const svg = await res.text()
      addSvgAsImage(svg)
    } catch {
      // network hiccup: show a message and let the user retry
      setOnlineError("Couldn't load this icon. Please try again.")
    }
  }

  const switchSource = (next: 'offline' | 'online') => {
    setSource(next)
    setShown(PAGE_SIZE)
    if (next === 'online' && query.trim() && !online.length && !onlineLoading) {
      void searchOnline(query)
    }
  }

  return (
    <div>
      <AppHeader icon={Shapes} title="Icons" onClose={onClose} />
      <div className="flex items-center gap-2 mb-3">
        <div className="flex items-center gap-2 h-9 rounded-[2px] bg-white/[0.06] border border-white/10 px-2.5 flex-1">
          <Search size={12} className="text-white/40 shrink-0" />
          <input
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            className="bg-transparent outline-none text-[12px] text-white w-full placeholder:text-white/35"
            placeholder={source === 'offline' ? 'Search 562 icons' : 'Search all icons'}
            aria-label="Search icons"
          />
          {onlineLoading && <Loader2 size={12} className="text-white/40 animate-spin shrink-0" />}
        </div>
        <input
          type="color"
          value={fill}
          onChange={(e) => setFill(e.target.value)}
          className="h-9 w-9 rounded-[2px] border border-white/15 cursor-pointer bg-transparent"
          title="Icon color"
          aria-label="Icon color"
        />
      </div>

      {/* source toggle */}
      <div className="flex gap-1.5 mb-3">
        <button
          onClick={() => switchSource('offline')}
          className={cn(
            'flex-1 h-8 rounded-[2px] text-[11px] font-semibold border transition-colors flex items-center justify-center gap-1.5',
            source === 'offline'
              ? 'bg-(--accent) text-(--ink-900) border-transparent'
              : 'border-white/12 text-white/60 hover:text-white'
          )}
          aria-pressed={source === 'offline'}
        >
          <HardDriveDownload size={12} /> Built-in
        </button>
        <button
          onClick={() => switchSource('online')}
          className={cn(
            'flex-1 h-8 rounded-[2px] text-[11px] font-semibold border transition-colors flex items-center justify-center gap-1.5',
            source === 'online'
              ? 'bg-(--accent) text-(--ink-900) border-transparent'
              : 'border-white/12 text-white/60 hover:text-white'
          )}
          aria-pressed={source === 'online'}
        >
          <Globe size={12} /> Iconify
        </button>
      </div>

      {source === 'offline' ? (
        <>
          <div className="grid grid-cols-4 gap-2">
            {offlineIcons.slice(0, shown).map((icon: IconDef) => (
              <button
                key={icon.id}
                onClick={() => addIconPath(icon.d, fill)}
                className={cn(
                  'flex flex-col items-center gap-1.5 rounded-[2px] border border-white/10 bg-white/[0.03] p-3 h-[80px]',
                  'hover:border-(--accent) hover:bg-(--accent)/10 transition-all'
                )}
                aria-label={`Add icon ${icon.name}`}
                title={`${icon.name}, in any color`}
              >
                <svg viewBox="0 0 100 100" className="h-7 w-7" fill="none" stroke={fill} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d={icon.d} />
                </svg>
                <span className="text-[10px] text-white/55 truncate w-full text-center">{icon.name}</span>
              </button>
            ))}
          </div>
          {shown < offlineIcons.length && (
            <button
              onClick={() => setShown((s) => s + PAGE_SIZE * 2)}
              className="w-full h-9 mt-3 rounded-[2px] border border-white/12 hover:bg-white/[0.06] text-white/70 text-[12px] font-semibold transition-colors"
            >
              Show more ({offlineIcons.length - shown} left)
            </button>
          )}
          {!offlineIcons.length && (
            <p className="text-center text-[12px] text-white/40 py-6">
              No icons found for “{query}”. Try <button className="text-(--text-dim) underline" onClick={() => switchSource('online')}>searching online</button>
            </p>
          )}
        </>
      ) : (
        <>
          {onlineError && <p className="text-[11px] text-amber-300/80 mb-2">{onlineError}</p>}
          {!query.trim() ? (
            <p className="text-center text-[12px] text-white/40 py-6">
              Search more than 200,000 icons.
            </p>
          ) : (
            <div className="grid grid-cols-4 gap-2">
              {online.map((ref) => (
                <button
                  key={ref}
                  onClick={() => void insertOnline(ref)}
                  className={cn(
                    'flex flex-col items-center gap-1.5 rounded-[2px] border border-white/10 bg-white/[0.03] p-3 h-[80px]',
                    'hover:border-(--accent) hover:bg-(--accent)/10 transition-all'
                  )}
                  aria-label={`Add icon ${ref}`}
                  title={`${ref}`}
                >
                  <IconThumb icon={ref} color={fill} />
                  <span className="text-[10px] text-white/55 truncate w-full text-center">{ref.split(':')[1]}</span>
                </button>
              ))}
            </div>
          )}
          {!onlineLoading && query.trim() && !online.length && !onlineError && (
            <p className="text-center text-[12px] text-white/40 py-6">No icons found for “{query}”</p>
          )}
        </>
      )}
    </div>
  )
}

/** lazy thumbnail: fetch the svg when the tile mounts / inputs change */
function IconThumb({ icon, color }: { icon: string; color: string }) {
  const [svg, setSvg] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    let latest = false
    void (async () => {
      // reset synchronously via the render key below; states flip when
      // the fetch settles (or fails) — never a cascading sync setState
      try {
        const res = await fetch(iconSvgUrl(icon, color))
        if (cancelled) return
        if (res.ok) setSvg(await res.text())
        else setFailed(true)
      } catch {
        if (!cancelled) setFailed(true)
      }
    })()
    return () => {
      cancelled = true
      latest = true
    }
  }, [icon, color])

  if (svg) return <div className="h-7 w-7 [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} aria-hidden="true" />
  if (failed) return <div className="h-7 w-7 rounded bg-white/[0.06] flex items-center justify-center text-[9px] text-white/30">n/a</div>
  return <div className="h-7 w-7 rounded bg-white/[0.06] animate-pulse" />
}
