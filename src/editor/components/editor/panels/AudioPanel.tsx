// Audio: a built-in sound pack, Openverse search (CC0), voiceover recording, and
// a pointer to Uploads for your own music.
import { useEffect, useMemo, useRef, useState } from 'react'
import { AudioLines, Loader2, Mic, Plus, Search, Square, Volume2 } from 'lucide-react'
import { PanelShell } from './panel-shell'
import { addSfxToCanvas, addStockSound } from '../add-element'
import { SFX_CATEGORIES, SFX_PACK, sfxUrl, type SfxCategory } from '@/lib/assets/sfx-pack'
import { playSfx } from '@/lib/sfx'
import { searchSounds } from '@/lib/openverse'
import { cn } from '@/lib/utils'
import { toast } from '@/hooks/use-toast'

/** normalized Openverse sound result */
interface StockSoundTile {
  id: string
  name: string
  duration: number
  preview: string
  tags: string[]
  credit: { provider: string; author: string; license: string; url: string }
}

/** hard stop at 5 minutes — voiceovers are page narration, not podcasts */
const MAX_VOICEOVER_MS = 5 * 60 * 1000

export function AudioPanel() {
  const [query, setQuery] = useState('')
  const [cat, setCat] = useState<SfxCategory | 'all'>('all')
  const [results, setResults] = useState<StockSoundTile[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busyTile, setBusyTile] = useState<string | null>(null)
  const [insertingSfx, setInsertingSfx] = useState<string | null>(null)

  // ── voiceover state ──
  const [recording, setRecording] = useState(false)
  const [recordMs, setRecordMs] = useState(0)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const tickRef = useRef<number | null>(null)

  const lastQuery = useRef('')

  // debounced live search (600 ms — the PhotosPanel cadence)
  useEffect(() => {
    const q = query.trim()
    const run = async () => {
      setBusy(true)
      setError(null)
      try {
        setResults(await searchSounds(q))
      } catch (err) {
        setError(err instanceof Error ? err.message : "Search isn't available right now.")
        setResults([])
      } finally {
        setBusy(false)
      }
    }
    const t = setTimeout(() => {
      if (q === lastQuery.current) return
      if (q.length < 2) {
        setResults(null)
        setError(null)
        return
      }
      lastQuery.current = q
      void run()
    }, 600)
    return () => clearTimeout(t)
  }, [query])

  const pack = useMemo(() => SFX_PACK.filter((s) => cat === 'all' || s.category === cat), [cat])

  const insertSfx = async (id: string) => {
    if (insertingSfx) return
    setInsertingSfx(id)
    try {
      await addSfxToCanvas(id)
      toast({ title: 'Sound added', description: 'It plays while presenting. Turn on Autoplay to include it in a video.' })
    } catch (err) {
      toast({ title: "Couldn't add the sound", description: err instanceof Error ? err.message : 'Please try again.' })
    } finally {
      setInsertingSfx(null)
    }
  }

  const insertStock = async (tile: StockSoundTile) => {
    if (busyTile) return
    setBusyTile(tile.id)
    try {
      await addStockSound(tile)
      toast({
        title: 'Sound added',
        description: `${tile.credit.author}, ${tile.credit.license} (${tile.credit.provider})`,
      })
    } catch (err) {
      toast({
        title: "Couldn't add the sound",
        description: err instanceof Error ? err.message : 'Try again or pick another sound.',
      })
    } finally {
      setBusyTile(null)
    }
  }

  // ── voiceover: MediaRecorder → chunked media store ──
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      // codec ladder: opus/webm everywhere modern, mp4 for Safari
      const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/mp4')
          ? 'audio/mp4'
          : ''
      const rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream)
      chunksRef.current = []
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data)
      }
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop())
        const blob = new Blob(chunksRef.current, { type: rec.mimeType || 'audio/webm' })
        void saveVoiceover(blob)
      }
      recorderRef.current = rec
      rec.start(250)
      setRecording(true)
      setRecordMs(0)
      const started = performance.now()
      tickRef.current = window.setInterval(() => {
        const ms = performance.now() - started
        setRecordMs(ms)
        if (ms >= MAX_VOICEOVER_MS) stopRecording()
      }, 200)
    } catch {
      toast({
        title: 'Microphone not available',
        description: 'Allow this site to use your microphone and try again.',
      })
    }
  }

  const stopRecording = () => {
    if (tickRef.current) {
      clearInterval(tickRef.current)
      tickRef.current = null
    }
    const rec = recorderRef.current
    if (rec && rec.state !== 'inactive') rec.stop()
    setRecording(false)
    recorderRef.current = null
  }

  const saveVoiceover = async (blob: Blob) => {
    if (blob.size < 512) {
      toast({ title: 'Recording too short', description: 'Record a little longer.' })
      return
    }
    try {
      const { addVoiceoverRecording } = await import('../add-element')
      await addVoiceoverRecording(blob)
      toast({ title: 'Recording added', description: "It's on the page and plays while presenting." })
    } catch (err) {
      toast({ title: "Couldn't save the recording", description: err instanceof Error ? err.message : 'Please try again.' })
    }
  }

  useEffect(() => () => stopRecording(), [])

  return (
    <PanelShell title="Audio">
      <div className="space-y-5 p-3">
        {/* ── 1. offline pack ── */}
        <section aria-label="Sound effects">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-white/50">Sound effects</h4>
            <span className="text-[10px] text-white/40">16 royalty-free sounds</span>
          </div>
          <div className="mt-2 flex flex-wrap gap-1">
            {(['all', 'transitions', 'impacts', 'ui', 'musical'] as const).map((c) => (
              <button
                key={c}
                onClick={() => setCat(c)}
                className={cn(
                  'rounded-[2px] px-2.5 py-1 text-[11px] font-medium transition-colors',
                  cat === c ? 'bg-(--accent) text-(--ink-900)' : 'bg-white/5 text-white/60 hover:bg-white/10',
                )}
                aria-pressed={cat === c}
              >
                {c === 'all' ? 'All' : SFX_CATEGORIES[c]}
              </button>
            ))}
          </div>
          <div className="mt-2 grid grid-cols-2 gap-1.5" data-testid="sfx-grid">
            {pack.map((s) => (
              <div
                key={s.id}
                className="group flex items-center gap-2 rounded-[2px] border border-white/10 bg-white/[0.03] p-2 hover:border-(--accent)/60"
              >
                <button
                  onClick={() => playSfx(s.id)}
                  title={`Play ${s.label}`}
                  aria-label={`Play ${s.label}`}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[2px] bg-white/5 text-white/70 transition-colors hover:bg-(--accent)/40 hover:text-white"
                >
                  <Volume2 size={14} />
                </button>
                <button
                  onClick={() => void insertSfx(s.id)}
                  disabled={insertingSfx === s.id}
                  title={`${s.hint}`}
                  className="flex min-w-0 flex-1 flex-col items-start text-left disabled:opacity-50"
                >
                  <span className="w-full truncate text-[12px] font-medium text-white/85">{s.label}</span>
                  <span className="w-full truncate text-[10px] text-white/40">{s.seconds}s · {s.hint}</span>
                </button>
                {insertingSfx === s.id && <Loader2 size={13} className="shrink-0 animate-spin text-white/50" />}
              </div>
            ))}
          </div>
        </section>

        {/* ── 2. Openverse search ── */}
        <section aria-label="Search sounds">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-white/50">More sounds</h4>
            <span className="text-[10px] text-white/40">Free to use</span>
          </div>
          <div className="mt-2 flex items-center gap-2 rounded-[2px] border border-white/10 bg-white/[0.03] px-3 py-2">
            <Search size={14} className="shrink-0 text-white/40" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search sounds"
              className="min-w-0 flex-1 bg-transparent text-[13px] text-white/85 outline-none placeholder:text-white/35"
              aria-label="Search sounds"
              data-testid="sound-search-input"
            />
            {busy && <Loader2 size={14} className="shrink-0 animate-spin text-white/40" />}
          </div>

          {error && (
            <p className="mt-2 rounded-[2px] border border-red-400/25 bg-red-400/10 p-2.5 text-[11px] text-red-200/90">{error}</p>
          )}

          {results !== null && results.length === 0 && !error && (
            <p className="mt-2 text-[11px] text-white/40">Nothing found. Try another word.</p>
          )}

          {results && results.length > 0 && (
            <div className="mt-2 space-y-1.5" data-testid="sound-results">
              {results.map((tile) => (
                <div
                  key={tile.id}
                  className="flex items-center gap-2 rounded-[2px] border border-white/10 bg-white/[0.03] p-2 hover:border-(--accent)/60"
                >
                  <button
                    onClick={() => {
                      const a = new Audio(tile.preview)
                      void a.play().catch(() => toast({ title: "Couldn't play the sound" }))
                    }}
                    title={`Play ${tile.name}`}
                    aria-label={`Play ${tile.name}`}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[2px] bg-white/5 text-white/70 transition-colors hover:bg-(--accent)/40 hover:text-white"
                  >
                    <Volume2 size={14} />
                  </button>
                  <button
                    onClick={() => void insertStock(tile)}
                    disabled={busyTile === tile.id}
                    className="flex min-w-0 flex-1 flex-col items-start text-left disabled:opacity-50"
                  >
                    <span className="w-full truncate text-[12px] font-medium text-white/85">{tile.name}</span>
                    <span className="w-full truncate text-[10px] text-white/40">
                      {tile.duration.toFixed(1)}s · {tile.credit.provider} · {tile.credit.author} — {tile.credit.license}
                    </span>
                  </button>
                  {busyTile === tile.id ? (
                    <Loader2 size={13} className="shrink-0 animate-spin text-white/50" />
                  ) : (
                    <Plus size={14} className="shrink-0 text-white/30" />
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* ── 3. voiceover ── */}
        <section aria-label="Voiceover">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-white/50">Voiceover</h4>
          <p className="mt-1 text-[11px] leading-relaxed text-white/40">
            Record narration for this page. It starts automatically while presenting.
          </p>
          <button
            onClick={() => (recording ? stopRecording() : void startRecording())}
            className={cn(
              'mt-2 flex w-full items-center justify-center gap-2 rounded-[2px] border px-3 py-2.5 text-[13px] font-semibold transition-colors',
              recording
                ? 'border-red-400/40 bg-red-500/20 text-red-200 hover:bg-red-500/30'
                : 'border-white/10 bg-white/[0.03] text-white/80 hover:border-(--accent)/60 hover:bg-(--accent)/15',
            )}
            data-testid="voiceover-button"
            aria-pressed={recording}
          >
            {recording ? <Square size={14} /> : <Mic size={14} />}
            {recording
              ? `Stop, ${(recordMs / 1000).toFixed(1)} s (5 min max)`
              : 'Record'}
          </button>
        </section>

        {/* ── 4. uploads hint ── */}
        <section aria-label="Your own audio">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-white/50">Your own audio</h4>
          <p className="mt-1 flex items-start gap-1.5 text-[11px] leading-relaxed text-white/40">
            <AudioLines size={13} className="mt-0.5 shrink-0" />
            <span>
              Add MP3, WAV or OGG files via Uploads.
            </span>
          </p>
        </section>
      </div>
    </PanelShell>
  )
}
