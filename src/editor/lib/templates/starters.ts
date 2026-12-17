// Easel starter templates. They come first in the library and power the Quick
// post screen. Photo slots are `frame` elements: drop a photo on one and it is
// cropped to fit. Text elements carry a `name` ("Heading", "Text") so the Quick
// post screen can offer them as fields.
import { createFrameElement, type AnyElement, type PageData } from '../types'
import { ln, sh, tx, type TemplateDef } from './helpers'

const INK = '#0F0E13', DIM = '#9A97A3', LIGHT = '#F2F0EC', PAPER = '#FBF8F3', ACCENT = '#FF5A1F', TEXT = '#1A1820', SUBTLE = '#6B6773'
const HEADING = 'Bricolage Grotesque', BODY = 'Inter'

let counter = 0
const page = (color: string, elements: AnyElement[], notes?: string): PageData => ({
  id: `ez_p${(counter += 1)}`, background: { type: 'solid', color }, elements, ...(notes ? { notes } : {}),
})
const heading = (x: number, y: number, w: number, h: number, text: string, fontSize: number, o: Record<string, unknown> = {}) =>
  tx({ x, y, width: w, height: h, text, fontSize, fontFamily: HEADING, bold: true, align: 'left', lineHeight: 1.02, letterSpacing: -1, fill: LIGHT, name: 'Heading', ...o })
const text = (x: number, y: number, w: number, h: number, value: string, fontSize: number, o: Record<string, unknown> = {}) =>
  tx({ x, y, width: w, height: h, text: value, fontSize, fontFamily: BODY, align: 'left', lineHeight: 1.4, fill: LIGHT, name: 'Text', ...o })
const photo = (x: number, y: number, w: number, h: number, o: Record<string, unknown> = {}) =>
  createFrameElement('rect', { x, y, width: w, height: h, fill: '#3A3945', radius: 0, name: 'Photo', ...o })
const block = (x: number, y: number, w: number, h: number, fill: string, o: Record<string, unknown> = {}) =>
  sh('rect', { x, y, width: w, height: h, fill, cornerRadius: 0, name: 'Shape', ...o })
const line = (x: number, y: number, w: number, stroke = DIM, strokeWidth = 2) => ln({ x, y, width: w, height: 0, stroke, strokeWidth, name: 'Line' })
/** A text placeholder for the user's own brand name or logo. */
const brand = (x: number, y: number, w: number, size: number, fill = LIGHT, o: Record<string, unknown> = {}) =>
  tx({ x, y, width: w, height: Math.round(size * 1.3), text: 'Studio Name', fontSize: size, fontFamily: HEADING, bold: true, letterSpacing: -0.5, fill, name: 'Brand', ...o })
/** A gradient from transparent to ink, so text on a photo stays readable. */
const scrim = (y: number, w: number, h: number) =>
  block(0, y, w, h, INK, { fillGradient: { type: 'linear', from: 'rgba(15,14,19,0)', to: 'rgba(15,14,19,0.92)', angle: 90 }, name: 'Scrim' })

const t = (slug: string, name: string, category: string, width: number, height: number, pages: PageData[]): TemplateDef =>
  ({ slug: `easel-${slug}`, name, category, width, height, accent: ACCENT, pages })

const pill = (x: number, y: number, w: number, label: string, fill = ACCENT, color = INK, size = 30) => [
  block(x, y, w, Math.round(size * 2), fill, { cornerRadius: size }),
  text(x, y + Math.round(size * 0.5), w, Math.round(size * 1.2), label, size, { align: 'center', bold: true, fill: color, lineHeight: 1 }),
]
const dot = (x: number, y: number, d: number, fill = ACCENT) => sh('ellipse', { x, y, width: d, height: d, fill, name: 'Shape' })

export const STARTER_TEMPLATES: TemplateDef[] = [
  t('tip-card', 'Tip of the week', 'social', 1080, 1080, [page(PAPER, [
    text(80, 80, 400, 40, 'TIP #01', 28, { fill: ACCENT, bold: true, letterSpacing: 4 }),
    heading(80, 200, 920, 380, 'One useful thing\nyour audience\ncan try today', 86, { fill: TEXT }),
    text(80, 650, 760, 160, 'Explain the tip in a sentence or two. Concrete beats clever.', 34, { fill: SUBTLE }),
    dot(860, 860, 140), brand(80, 940, 500, 40, TEXT),
  ])]),
  t('checklist', 'Checklist', 'social', 1080, 1350, [page(INK, [
    heading(80, 110, 920, 220, 'Before you\nget started', 96),
    ...[0, 1, 2, 3].flatMap((i) => [
      dot(80, 440 + i * 190, 56), text(176, 444 + i * 190, 824, 56, ['First thing to check', 'Second thing to check', 'Third thing to check', 'Last one, the easy one'][i], 40, { bold: true }),
      text(176, 504 + i * 190, 824, 50, 'A short line of extra context.', 28, { fill: DIM }),
    ]),
    brand(80, 1230, 600, 40),
  ])]),
  t('event-invite', 'Event invite', 'social', 1080, 1350, [page(ACCENT, [
    photo(80, 80, 920, 760, { radius: 40 }),
    ...pill(110, 110, 260, 'SAT 14 JUN', INK, LIGHT, 26),
    heading(80, 900, 920, 220, 'You are\ninvited', 110, { fill: INK, lineHeight: 0.95 }),
    text(80, 1160, 620, 100, 'Venue name, street 1\nDoors open 19:00', 30, { fill: INK }),
    brand(700, 1210, 300, 40, INK, { align: 'right' }),
  ])]),
  t('snapshot', 'Snapshot', 'social', 1080, 1350, [page('#26252D', [
    block(110, 120, 860, 1060, PAPER, { cornerRadius: 8 }),
    photo(150, 160, 780, 780),
    text(150, 990, 780, 60, 'A caption, like on the back of a print', 36, { fill: TEXT, align: 'center', name: 'Heading' }),
    text(150, 1070, 780, 44, 'place · year', 26, { fill: SUBTLE, align: 'center' }),
    brand(240, 1236, 600, 40, LIGHT, { align: 'center' }),
  ])]),
  t('stat-post', 'Big number', 'social', 1080, 1080, [page(INK, [
    heading(70, 180, 940, 360, '87%', 340, { fill: ACCENT, letterSpacing: -12, lineHeight: 0.9 }),
    heading(80, 600, 920, 160, 'of something worth\nsharing with people', 60),
    text(80, 800, 920, 50, 'Source: where this number comes from', 26, { fill: DIM }),
    line(80, 930, 920, '#3A3945', 2), brand(80, 960, 600, 40),
  ])]),
  t('story-countdown', 'Countdown story', 'social', 1080, 1920, [page(INK, [
    text(80, 260, 920, 50, 'STARTS IN', 34, { fill: DIM, bold: true, letterSpacing: 6, align: 'center' }),
    heading(80, 360, 920, 560, '3', 560, { align: 'center', fill: ACCENT, lineHeight: 1 }),
    heading(80, 960, 920, 120, 'days', 110, { align: 'center' }),
    photo(140, 1160, 800, 460, { radius: 32 }),
    brand(240, 1700, 600, 48, LIGHT, { align: 'center' }),
  ])]),
  t('story-cover', 'Cover story', 'social', 1080, 1920, [page(INK, [
    photo(0, 0, 1080, 1920), block(0, 0, 1080, 520, INK, { fillGradient: { type: 'linear', from: 'rgba(15,14,19,0.85)', to: 'rgba(15,14,19,0)', angle: 90 }, name: 'Scrim' }),
    heading(60, 120, 960, 220, 'ISSUE', 230, { align: 'center', letterSpacing: 8, lineHeight: 0.9 }),
    scrim(1340, 1080, 580),
    text(80, 1560, 640, 60, 'The headline of this week', 44, { bold: true }),
    text(80, 1630, 640, 100, 'A short line that makes people tap through.', 32, { fill: DIM }),
    text(760, 1660, 240, 50, 'No. 01', 32, { align: 'right', bold: true, fill: ACCENT }),
  ])]),
  t('story-split', 'Split story', 'social', 1080, 1920, [page(PAPER, [
    block(0, 0, 1080, 860, ACCENT),
    heading(80, 300, 920, 360, 'Something\nnew is\ncoming', 120, { fill: INK, lineHeight: 0.95 }),
    photo(80, 940, 920, 760, { radius: 32 }),
    brand(80, 1760, 500, 44, TEXT),
  ])]),
  t('pitch-deck', 'Pitch deck', 'presentation', 1920, 1080, [
    page(INK, [block(0, 0, 24, 1080, ACCENT), brand(140, 120, 600, 48), heading(140, 380, 1300, 320, 'The name of\nyour idea', 140, { lineHeight: 0.95 }), text(140, 780, 1000, 60, 'A one-line description, presenter, date', 36, { fill: DIM })], 'Open with the problem, not with yourself.'),
    page(INK, [text(140, 140, 800, 50, 'THE PROBLEM', 30, { fill: ACCENT, bold: true, letterSpacing: 6 }), heading(140, 240, 1640, 400, 'Describe the problem in one\nsentence people will remember.', 92), text(140, 760, 1100, 160, 'Add one or two facts that show it is real.', 40, { fill: DIM })]),
    page(PAPER, [heading(140, 200, 900, 420, '3×', 420, { fill: ACCENT, letterSpacing: -10, lineHeight: 0.9 }), heading(1080, 280, 700, 260, 'The result that\nmatters most', 72, { fill: TEXT }), text(1080, 580, 700, 200, 'Explain where the number comes from.', 36, { fill: SUBTLE })]),
    page(INK, [text(140, 140, 800, 50, 'HOW IT WORKS', 30, { fill: ACCENT, bold: true, letterSpacing: 6 }), ...[0, 1, 2].flatMap((i) => [
      heading(140 + i * 560, 300, 140, 140, `${i + 1}`, 120, { fill: ACCENT }), heading(140 + i * 560, 470, 480, 70, ['Step one', 'Step two', 'Step three'][i], 48), text(140 + i * 560, 560, 480, 240, 'A sentence or two on what happens here.', 32, { fill: DIM }),
    ])]),
    page(ACCENT, [heading(140, 340, 1640, 300, 'Thank you', 220, { fill: INK }), text(140, 760, 1200, 60, 'name@example.com · yourwebsite.com', 40, { fill: INK })]),
  ]),
  t('video-thumbnail', 'Video thumbnail', 'thumbnail', 1280, 720, [page(ACCENT, [
    createFrameElement('circle', { x: 700, y: 80, width: 560, height: 560, fill: '#3A3945', name: 'Photo' }),
    heading(60, 140, 680, 440, 'HOW I\nDID IT', 150, { fill: INK, lineHeight: 0.92 }),
    ...pill(60, 600, 240, 'NEW', INK, LIGHT, 28),
  ])]),
  t('event-flyer', 'Event flyer A5', 'print', 1165, 1654, [page(PAPER, [
    block(80, 80, 300, 300, ACCENT, { cornerRadius: 24 }),
    heading(80, 120, 300, 140, '14', 140, { fill: INK, align: 'center' }), text(80, 270, 300, 50, 'JUNE', 36, { fill: INK, bold: true, align: 'center', letterSpacing: 6 }),
    heading(80, 460, 1005, 300, 'Name of\nthe event', 130, { fill: TEXT, lineHeight: 0.95 }),
    photo(80, 820, 1005, 520, { radius: 24 }),
    text(80, 1390, 700, 120, 'Venue name\nStreet 1, City', 32, { fill: TEXT }), brand(685, 1450, 400, 48, TEXT, { align: 'right' }),
  ])]),
  t('name-card', 'Name card', 'print', 1004, 650, [
    page(ACCENT, [heading(80, 230, 844, 130, 'Studio Name', 110, { fill: INK, align: 'center', name: 'Brand' })]),
    page(INK, [dot(80, 80, 64), heading(80, 360, 840, 70, 'Firstname Lastname', 52), text(80, 440, 840, 44, 'What you do', 28, { fill: DIM }), text(80, 520, 840, 44, 'name@example.com · yourwebsite.com', 24)]),
  ]),
  t('letterhead', 'Letterhead A4', 'document', 1240, 1754, [page('#FFFFFF', [
    block(0, 0, 1240, 16, ACCENT), brand(90, 100, 500, 48, TEXT), text(650, 104, 500, 100, 'Street 1, City\nname@example.com', 22, { fill: SUBTLE, align: 'right' }),
    heading(90, 330, 1060, 70, 'Subject of the letter', 48, { fill: TEXT }), text(90, 430, 1060, 1100, 'Start writing here.', 26, { fill: TEXT, lineHeight: 1.6 }),
  ])]),
]
