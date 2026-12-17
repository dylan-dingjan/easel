// Every document size in one place. The dashboard, the resize dialog, the page size
// and the physical print size in a PDF all read from here.

export interface SizeFormat {
  id: string
  label: string
  width: number
  height: number
  /** Print sizes: the physical size in millimeters. */
  mm?: [number, number]
}
export interface FormatGroup { id: string; label: string; sizes: SizeFormat[] }

const px = (id: string, label: string, width: number, height: number): SizeFormat => ({ id, label, width, height })
const printSize = (id: string, label: string, w: number, h: number, dpi: number): SizeFormat => ({
  id, label, mm: [w, h], width: Math.round((w / 25.4) * dpi), height: Math.round((h / 25.4) * dpi),
})

export const FORMAT_GROUPS: FormatGroup[] = [
  { id: 'instagram', label: 'Instagram', sizes: [
    px('ig-post', 'Instagram post (4:5)', 1080, 1350),
    px('ig-square', 'Instagram post (square)', 1080, 1080),
    px('ig-story', 'Instagram story', 1080, 1920),
    px('ig-grid', 'Instagram post (3:4)', 1080, 1440),
    px('ig-landscape', 'Instagram post (landscape)', 1080, 566),
    px('ig-reel', 'Reel cover', 1080, 1920),
    px('ig-highlight', 'Highlight cover', 1080, 1920),
    px('ig-profile', 'Profile picture', 720, 720),
  ] },
  { id: 'presentation', label: 'Presentations', sizes: [
    px('presentation', 'Presentation (16:9)', 1920, 1080),
    px('presentation-43', 'Presentation (4:3)', 1440, 1080),
    px('presentation-portrait', 'Mobile presentation', 1080, 1920),
  ] },
  { id: 'video', label: 'Video', sizes: [
    px('yt-thumb', 'YouTube thumbnail', 1280, 720),
    px('yt-banner', 'YouTube banner', 2560, 1440),
    px('yt-end-screen', 'YouTube end screen', 1920, 1080),
    px('video-landscape', 'Landscape video', 1920, 1080),
    px('video-portrait', 'Portrait video', 1080, 1920),
    px('video-square', 'Square video', 1080, 1080),
    px('video-4k', 'Video 4K', 3840, 2160),
    px('tiktok', 'TikTok', 1080, 1920),
  ] },
  { id: 'social', label: 'Other social media', sizes: [
    px('fb-post', 'Facebook post', 1200, 1500),
    px('fb-cover', 'Facebook cover', 1640, 624),
    px('fb-event', 'Facebook event', 1920, 1005),
    px('li-post', 'LinkedIn post', 1200, 1500),
    px('li-banner', 'LinkedIn banner', 1584, 396),
    px('li-company', 'LinkedIn company cover', 1128, 191),
    px('x-post', 'X post', 1600, 900),
    px('x-header', 'X header', 1500, 500),
    px('threads', 'Threads post', 1080, 1350),
    px('pin', 'Pinterest pin', 1000, 1500),
    px('whatsapp', 'WhatsApp status', 1080, 1920),
    px('link-preview', 'Link preview', 1200, 630),
  ] },
  { id: 'documents', label: 'Documents', sizes: [
    printSize('a4', 'A4 portrait', 210, 297, 150),
    printSize('a4-landscape', 'A4 landscape', 297, 210, 150),
    printSize('a5', 'A5 portrait', 148, 210, 200),
    printSize('a5-landscape', 'A5 landscape', 210, 148, 200),
    printSize('letter', 'US Letter', 215.9, 279.4, 150),
  ] },
  { id: 'print', label: 'Print', sizes: [
    printSize('business-card', 'Business card', 85, 55, 300),
    printSize('business-card-portrait', 'Business card (portrait)', 55, 85, 300),
    printSize('business-card-bleed', 'Business card with 3 mm bleed', 91, 61, 300),
    printSize('a6', 'Postcard A6', 148, 105, 300),
    printSize('a6-portrait', 'Flyer A6', 105, 148, 300),
    printSize('dl', 'Flyer DL', 99, 210, 250),
    printSize('square-card', 'Square card', 148, 148, 250),
    printSize('photo-10x15', 'Photo 10 × 15 cm', 150, 100, 300),
    printSize('photo-20x30', 'Photo 20 × 30 cm', 300, 200, 200),
    printSize('a3', 'Poster A3', 297, 420, 150),
    printSize('a2', 'Poster A2', 420, 594, 120),
    printSize('a1', 'Poster A1', 594, 841, 100),
    printSize('rollup', 'Roll-up banner 85 × 200 cm', 850, 2000, 60),
  ] },
  { id: 'web', label: 'Web and more', sizes: [
    px('web-hero', 'Website hero', 2560, 1440),
    px('web-banner', 'Web banner', 1920, 600),
    px('email-header', 'Newsletter header', 1200, 400),
    px('logo', 'Logo', 1000, 1000),
    px('app-icon', 'App icon', 1024, 1024),
    px('wallpaper', 'Desktop wallpaper', 3840, 2160),
    px('phone-wallpaper', 'Phone wallpaper', 1290, 2796),
    px('album-cover', 'Album cover', 3000, 3000),
  ] },
]

export const SIZE_FORMATS: SizeFormat[] = FORMAT_GROUPS.flatMap((g) => g.sizes)
export const formatById = (id: string): SizeFormat | undefined => SIZE_FORMATS.find((f) => f.id === id)

/** The sizes shown first everywhere. */
export const QUICK_FORMATS = ['ig-post', 'ig-square', 'ig-story', 'presentation', 'yt-thumb', 'a4', 'business-card', 'a3']
  .map((id) => formatById(id)!)

export const formatSizeLabel = (f: SizeFormat): string =>
  f.mm ? `${f.mm[0]} × ${f.mm[1]} mm` : `${f.width} × ${f.height} px`

export const formatOf = (w: number, h: number): SizeFormat | undefined => SIZE_FORMATS.find((f) => f.width === w && f.height === h)

/** PDF points per pixel. Print sizes get their physical size, so an A4 prints as a real
 *  A4; screen sizes use the usual 96 pixels per inch. */
export function pointsPerPixel(w: number, h: number): number {
  const f = SIZE_FORMATS.find((x) => x.mm && x.width === w && x.height === h)
  return f?.mm ? ((f.mm[0] / 25.4) * 72) / w : 0.75
}

/** Smallest and largest side the editor supports. */
export const MIN_SIDE = 40
export const MAX_SIDE = 8000
