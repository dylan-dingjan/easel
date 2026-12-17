import { useCallback, useEffect, useRef, useState } from 'react'
import { Plus, Trash2, Wand2 } from 'lucide-react'
import { useEditorStore, selectedElements } from '@/store/editor-store'
import { PanelShell } from './panel-shell'
import { createImageElement, type AnyElement } from '@/lib/types'
import { FONTS } from '@/lib/editor-utils'
import { ensureFontLoaded } from '@/lib/fonts/loader'
import { toast } from '@/hooks/use-toast'
import { cn } from '@/lib/utils'
import { uploadMedia } from '../../../../data/media'
import { BUILTIN_LOGOS, DEFAULT_KIT, allBrandKits, saveBrandKit, deleteBrandKit, type SavedBrandKit } from '../../../../data/brands'

const ACTIVE_KIT_KEY = 'easel-brand-kit'

/** colour distance for "apply brand to page" nearest-colour mapping */
function colorDistance(a: string, b: string): number {
  const hex = (c: string) => {
    const h = c.replace('#', '')
    const f = h.length === 3 ? h.split('').map((x) => x + x).join('') : h
    return [parseInt(f.slice(0, 2), 16) || 0, parseInt(f.slice(2, 4), 16) || 0, parseInt(f.slice(4, 6), 16) || 0]
  }
  const [r1, g1, b1] = hex(a)
  const [r2, g2, b2] = hex(b)
  return (r1 - r2) ** 2 + (g1 - g2) ** 2 + (b1 - b2) ** 2
}

/** Brand: the built-in default kit, plus your own kits. */
export function BrandPanel() {
  const state = useEditorStore()
  const updateElements = state.updateElements
  const selected = selectedElements(state)
  const setBrand = state.setBrand
  const logoInputRef = useRef<HTMLInputElement>(null)
  const [kits, setKits] = useState<SavedBrandKit[]>([DEFAULT_KIT])
  const [activeId, setActiveId] = useState<string>(() => localStorage.getItem(ACTIVE_KIT_KEY) ?? 'default')
  const kit = kits.find((m) => m.id === activeId) ?? DEFAULT_KIT

  useEffect(() => { allBrandKits().then(setKits).catch(() => toast({ title: "Couldn't load brand kits" })) }, [])
  useEffect(() => {
    setBrand(kit)
    localStorage.setItem(ACTIVE_KIT_KEY, kit.id)
    ensureFontLoaded(kit.headingFont)
    ensureFontLoaded(kit.bodyFont)
  }, [kit, setBrand])

  // Debounce writes: a color picker fires dozens of times per second.
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const updateKit = useCallback((m: SavedBrandKit) => {
    setKits((l) => l.map((x) => (x.id === m.id ? m : x)))
    if (saveTimer.current) clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(() => {
      void saveBrandKit(m).catch(() => toast({ title: "Couldn't save the brand kit", variant: 'destructive' }))
    }, 500)
  }, [])

  const createKit = async (from: SavedBrandKit) => {
    try {
      const copy = { ...from, name: from.builtIn ? 'New brand kit' : `${from.name} (copy)`, builtIn: undefined, id: undefined }
      const id = await saveBrandKit(copy)
      setKits((l) => [...l, { ...copy, id }])
      setActiveId(id)
    } catch { toast({ title: "Couldn't create the brand kit", variant: 'destructive' }) }
  }

  const applyColor = (c: string) => {
    if (!selected.length) {
      toast({ title: 'Select an element first' })
      return
    }
    for (const el of selected) {
      if (el.type === 'text' || ['rect', 'ellipse', 'triangle', 'star', 'path'].includes(el.type)) {
        updateElements([el.id], { fill: c })
      } else if (el.type === 'line' || el.type === 'stroke') {
        updateElements([el.id], { stroke: c })
      } else if (el.type === 'sticker') {
        toast({ title: 'Stickers keep their own colors' })
      }
    }
    toast({ title: 'Brand color applied' })
  }

  const applyFont = (family: string, heading: boolean) => {
    const texts = selected.filter((e) => e.type === 'text')
    if (!texts.length) {
      toast({ title: 'Select a text element first' })
      return
    }
    updateElements(texts.map((t) => t.id), { fontFamily: family, bold: heading })
    toast({ title: 'Font applied' })
  }

  /** "Apply brand": recolour every element to its nearest brand colour + swap fonts */
  const applyBrandToPage = () => {
    const s = useEditorStore.getState()
    const page = s.pages[s.currentPage]
    const colors = kit.colors
    let recoloured = 0
    let refonted = 0
    for (const el of page.elements) {
      const patch: Partial<Record<string, unknown>> = {}
      const current = fillColorOf(el)
      if (current && colors.length) {
        const nearest = colors.reduce((best, c) => (colorDistance(current, c) < colorDistance(current, best) ? c : best), colors[0])
        if (nearest !== current) {
          if (el.type === 'text' || ['rect', 'ellipse', 'triangle', 'star', 'path'].includes(el.type)) patch.fill = nearest
          else patch.stroke = nearest
          recoloured += 1
        }
      }
      if (el.type === 'text') {
        const big = (el as { fontSize: number }).fontSize >= 48
        const family = big ? kit.headingFont : kit.bodyFont
        if (family !== (el as { fontFamily: string }).fontFamily) {
          patch.fontFamily = family
          refonted += 1
        }
      }
      if (Object.keys(patch).length) updateElements([el.id], patch)
    }
    toast({ title: 'Brand applied', description: `Updated ${recoloured} colors and ${refonted} fonts` })
  }

  const placeLogo = (src: string, w: number, h: number) => {
    const s = useEditorStore.getState()
    const scale = Math.min((s.width * 0.35) / w, (s.height * 0.35) / h)
    const bw = Math.round(w * scale)
    const bh = Math.round(h * scale)
    s.addElement(createImageElement(src, w, h, {
      x: Math.round((s.width - bw) / 2), y: Math.round((s.height - bh) / 2), width: bw, height: bh,
    }))
  }
  const placeLogoFromUrl = (src: string) => {
    const img = new window.Image()
    img.onload = () => placeLogo(src, img.naturalWidth || 500, img.naturalHeight || 500)
    img.onerror = () => toast({ title: "Couldn't load the logo", variant: 'destructive' })
    img.src = src
  }
  const uploadLogo = async (file: File) => {
    try {
      const item = await uploadMedia(file, file.name, { hidden: true })
      updateKit({ ...kit, logos: [item.url, ...(kit.logos ?? [])].slice(0, 24) })
      placeLogoFromUrl(item.url)
    } catch (e) {
      toast({ title: "Couldn't add the logo", description: e instanceof Error ? e.message : undefined, variant: 'destructive' })
    }
  }

  const sectionHeading = 'mt-6 mb-2 text-[12px] font-semibold text-white/60'
  const buttonClass = 'h-10 rounded-[2px] border border-white/12 hover:bg-white/10 text-[13px] font-medium text-white/85'

  return (
    <PanelShell title="Brand">
      <div className="flex gap-2">
        <select
          value={kit.id} onChange={(e) => setActiveId(e.target.value)} aria-label="Brand kit"
          className="flex-1 min-w-0 h-10 rounded-[2px] !bg-(--ink-700) border border-white/10 !px-2 text-[13px] [color-scheme:dark]"
        >
          {kits.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
        <button className={cn(buttonClass, 'w-10 flex items-center justify-center shrink-0')} onClick={() => void createKit(kit)} aria-label="New brand kit" title="New brand kit, for example for a client"><Plus size={16} /></button>
      </div>
      {!kit.builtIn && (
        <div className="flex gap-2 mt-2">
          <input
            value={kit.name} maxLength={60} onChange={(e) => updateKit({ ...kit, name: e.target.value })} aria-label="Brand kit name"
            className="flex-1 min-w-0 h-10 rounded-[2px] !bg-white/[0.05] border border-white/10 !px-3 text-[13px]"
          />
          <button
            className={cn(buttonClass, 'w-10 flex items-center justify-center shrink-0')} aria-label="Delete brand kit"
            onClick={() => {
              if (!window.confirm(`Delete brand kit "${kit.name}"? Your designs stay as they are.`)) return
              if (saveTimer.current) clearTimeout(saveTimer.current)
              void deleteBrandKit(kit.id).then(() => { setKits((l) => l.filter((m) => m.id !== kit.id)); setActiveId('default') })
            }}
          ><Trash2 size={15} /></button>
        </div>
      )}

      <h4 className={sectionHeading}>Logos</h4>
      <div className="grid grid-cols-2 gap-2">
        {kit.builtIn && BUILTIN_LOGOS.map((l) => (
          <button
            key={l.src} onClick={() => placeLogo(l.src, l.w, l.h)} title={l.name} aria-label={`Place logo ${l.name}`}
            className="h-20 !p-3 rounded-[2px] border border-white/10 hover:border-(--accent) flex items-center justify-center"
            style={{ background: l.background === 'light' ? '#FBF8F3' : '#0F0E13' }}
          ><img src={l.src} alt="" className="!max-w-full max-h-full object-contain" /></button>
        ))}
        {(kit.builtIn ? [] : kit.logos ?? []).map((src, i) => (
          <div key={src} className="relative h-20 rounded-[2px] border border-white/10 hover:border-(--accent) bg-[#9a97a3]">
            <button className="w-full h-full !p-3 flex items-center justify-center" onClick={() => placeLogoFromUrl(src)} aria-label={`Place logo ${i + 1}`}>
              <img src={src} alt="" className="!max-w-full max-h-full object-contain" />
            </button>
            <button className="absolute top-0 right-0 w-8 h-8 flex items-center justify-center text-black/60 hover:text-black" aria-label={`Remove logo ${i + 1}`} onClick={() => updateKit({ ...kit, logos: (kit.logos ?? []).filter((_, j) => j !== i) })}><Trash2 size={13} /></button>
          </div>
        ))}
        {!kit.builtIn && (
          <button className="h-20 rounded-[2px] border border-dashed border-white/20 hover:border-(--accent) text-[12px] text-white/60 flex flex-col items-center justify-center gap-1" onClick={() => logoInputRef.current?.click()}><Plus size={16} /> Add logo</button>
        )}
        <input ref={logoInputRef} type="file" accept="image/*" className="hidden" aria-label="Logo file" onChange={(e) => { const f = e.target.files?.[0]; if (f) void uploadLogo(f); e.target.value = '' }} />
      </div>

      <h4 className={sectionHeading}>Colors</h4>
      <div className="grid grid-cols-6 gap-2">
        {kit.colors.map((c, i) => (
          <button key={`${c}-${i}`} className="aspect-square rounded-[2px] border border-white/20 hover:border-white" style={{ background: c }} onClick={() => applyColor(c)} title={`Apply ${c}`} aria-label={`Apply color ${c}`} />
        ))}
      </div>
      {!kit.builtIn && (
        <div className="flex flex-wrap gap-2 mt-2">
          {kit.colors.map((c, i) => (
            <label key={i} className="flex items-center gap-1 text-[11px] text-white/60">
              <input type="color" value={c} className="w-8 h-8 rounded-[2px]" aria-label={`Change color ${i + 1}`} onChange={(e) => updateKit({ ...kit, colors: kit.colors.map((x, j) => (j === i ? e.target.value.toUpperCase() : x)) })} />
              <button className="w-6 h-8 flex items-center justify-center hover:text-white" aria-label={`Remove color ${i + 1}`} onClick={() => updateKit({ ...kit, colors: kit.colors.filter((_, j) => j !== i) })}><Trash2 size={11} /></button>
            </label>
          ))}
          {kit.colors.length < 16 && <button className={cn(buttonClass, 'h-8 !px-2 text-[12px]')} onClick={() => updateKit({ ...kit, colors: [...kit.colors, '#9A97A3'] })}>Add color</button>}
        </div>
      )}

      <h4 className={sectionHeading}>Fonts</h4>
      {([['Headings', 'headingFont', true], ['Body', 'bodyFont', false]] as const).map(([label, field, isHeading]) => (
        <div key={field} className="flex items-center gap-2 mb-2">
          {kit.builtIn ? (
            <span className="flex-1 min-w-0 truncate text-[17px]" style={{ fontFamily: kit[field], fontWeight: isHeading ? 700 : 400 }}>{kit[field]}</span>
          ) : (
            <select value={kit[field]} onChange={(e) => updateKit({ ...kit, [field]: e.target.value })} aria-label={label} className="flex-1 min-w-0 h-10 rounded-[2px] !bg-(--ink-700) border border-white/10 !px-2 text-[13px] [color-scheme:dark]">
              {FONTS.map((f) => <option key={f.family} value={f.family}>{f.label}</option>)}
            </select>
          )}
          <button className={cn(buttonClass, '!px-3 shrink-0')} onClick={() => applyFont(kit[field], isHeading)}>{label}</button>
        </div>
      ))}

      <button className="w-full h-11 mt-5 btn-cv text-[13px] flex items-center justify-center gap-2" onClick={applyBrandToPage}><Wand2 size={15} /> Apply brand to this page</button>
      <p className="mt-2 text-[11px] text-white/50">Maps every color to the closest brand color and swaps the fonts.</p>
    </PanelShell>
  )
}

function fillColorOf(el: AnyElement): string | null {
  if (el.type === 'text') return (el as { fill: string }).fill
  if (el.type === 'line' || el.type === 'stroke') return (el as { stroke: string }).stroke
  if (['rect', 'ellipse', 'triangle', 'star', 'path'].includes(el.type)) return (el as { fill: string }).fill
  return null
}
