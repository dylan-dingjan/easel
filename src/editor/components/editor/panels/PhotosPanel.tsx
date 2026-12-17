import { useEffect, useRef, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { PanelShell } from './panel-shell'
import { addStockPhoto } from '../add-element'
import { searchPhotos, type FreePhoto } from '@/lib/openverse'
import { toast } from '@/hooks/use-toast'

/** Free stock photos via Openverse. */
export function PhotosPanel() {
  return (
    <PanelShell title="Photos">
      <FreePhotoSearch />
    </PanelShell>
  )
}

const fieldClass = 'w-full h-10 rounded-(--r-1) bg-white/[0.05] border border-white/10 !px-3 text-[13px] outline-none focus:border-(--accent) placeholder:text-white/40'

function FreePhotoSearch() {
  const [query, setQuery] = useState('')
  const [photos, setPhotos] = useState<FreePhoto[]>([])
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(false)
  const [reachedEnd, setReachedEnd] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [placingId, setPlacingId] = useState<string | null>(null)
  const requestRound = useRef(0)

  const fetchPage = async (q: string, p: number) => {
    const round = ++requestRound.current
    setLoading(true)
    setError(null)
    try {
      const batch = await searchPhotos(q, p)
      if (round !== requestRound.current) return
      setPhotos((v) => (p === 1 ? batch : [...v, ...batch]))
      setPage(p)
      setReachedEnd(batch.length < 20)
    } catch (e) {
      if (round === requestRound.current) setError(e instanceof Error ? e.message : "Search isn't available right now.")
    } finally {
      if (round === requestRound.current) setLoading(false)
    }
  }

  useEffect(() => {
    const q = query.trim()
    if (q.length < 2) { requestRound.current += 1; setPhotos([]); setLoading(false); return }
    const t = setTimeout(() => void fetchPage(q, 1), 600)
    return () => clearTimeout(t)
  }, [query])

  const place = async (f: FreePhoto) => {
    if (placingId) return
    setPlacingId(f.id)
    try { await addStockPhoto(f) } catch (e) {
      toast({ title: "Couldn't fetch the photo", description: e instanceof Error ? e.message : undefined, variant: 'destructive' })
    } finally { setPlacingId(null) }
  }

  return (
    <>
      <input className={fieldClass} placeholder="Search, for example 'paper texture'" aria-label="Search free photos" value={query} onChange={(e) => setQuery(e.target.value)} />
      <p className="mt-2 text-[11px] text-white/50">Via Openverse. Free to use, including commercially, with no attribution required.</p>
      {error && <p className="mt-3 text-[13px] text-(--fail)">{error}</p>}
      <div className="grid grid-cols-2 gap-2 mt-3">
        {photos.map((f) => (
          <button key={f.id} onClick={() => void place(f)} className="relative aspect-[3/2] overflow-hidden rounded-[2px] border border-white/10 hover:border-(--accent)" aria-label={`Place ${f.title || 'photo'}`} title={`${f.title}, ${f.credit.author}`}>
            <img src={f.thumb} alt={f.title} loading="lazy" className="w-full h-full object-cover" />
            {placingId === f.id && <span className="absolute inset-0 bg-black/60 flex items-center justify-center"><Loader2 size={18} className="animate-spin" /></span>}
          </button>
        ))}
        {loading && Array.from({ length: 4 }, (_, i) => <div key={i} className="cv-skeleton aspect-[3/2]" />)}
      </div>
      {!loading && query.trim().length > 1 && !photos.length && !error && <p className="mt-4 text-[13px] text-white/60">Nothing found. Try another word.</p>}
      {!loading && photos.length > 0 && !reachedEnd && <button className="w-full h-10 mt-3 text-[13px] text-white/70 border border-white/10 rounded-[2px] hover:bg-white/10" onClick={() => void fetchPage(query.trim(), page + 1)}>Show more</button>}
    </>
  )
}
