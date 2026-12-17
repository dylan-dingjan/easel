// Openverse: free images and sounds, no API key needed. Only CC0 and public domain,
// so everything may be used in commercial work without attribution.
const BASE = 'https://api.openverse.org/v1'

interface RawResult {
  id: string; title?: string; creator?: string; license: string; foreign_landing_url?: string
  url: string; thumbnail?: string; width?: number; height?: number; duration?: number
}
export interface Credit { provider: string; author: string; license: string; url: string }
export interface FreePhoto {
  id: string; title: string; thumb: string; download: string; alternates: string[]
  width: number; height: number; credit: Credit
}
export interface FreeSound { id: string; name: string; duration: number; preview: string; tags: string[]; credit: Credit }

async function search(kind: 'images' | 'audio', q: string, page: number): Promise<RawResult[]> {
  const r = await fetch(`${BASE}/${kind}/?license=cc0,pdm&page_size=20&page=${page}&q=${encodeURIComponent(q)}`)
  if (r.status === 429) throw new Error('Too many searches. Try again in a minute.')
  // Past the last page Openverse answers 404 instead of an empty list.
  if (r.status === 404) return []
  if (!r.ok) throw new Error("Openverse search isn't available right now.")
  return ((await r.json()) as { results?: RawResult[] }).results ?? []
}

const credit = (r: RawResult): Credit => ({
  provider: 'Openverse',
  author: r.creator || 'Unknown',
  license: r.license === 'cc0' ? 'CC0' : 'Public domain',
  url: r.foreign_landing_url ?? `https://openverse.org/image/${r.id}`,
})

export async function searchPhotos(q: string, page = 1): Promise<FreePhoto[]> {
  return (await search('images', q, page)).map((r) => {
    const thumb = `${BASE}/images/${r.id}/thumb/`
    return {
      id: r.id, title: r.title ?? '', thumb,
      // The original lives at the source and can't always be fetched from the
      // browser; Openverse's own copy can.
      download: r.url, alternates: [`${thumb}?full_size=true&compressed=false`, thumb],
      width: r.width ?? 1200, height: r.height ?? 800, credit: credit(r),
    }
  })
}

export async function searchSounds(q: string): Promise<FreeSound[]> {
  return (await search('audio', q, 1)).map((r) => ({
    id: r.id, name: r.title ?? 'Sound', duration: (r.duration ?? 0) / 1000, preview: r.url, tags: [], credit: credit(r),
  }))
}
