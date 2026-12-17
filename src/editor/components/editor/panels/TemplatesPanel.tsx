import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { Search, Sparkles, Clock, X, Check, Gem, BadgeCheck, BookMarked, Trash2, Braces } from 'lucide-react'
import { TEMPLATES, type TemplateDef } from '@/lib/templates'
import { fillTemplateFields } from '@/lib/templates/fields'
import { useEditorStore } from '@/store/editor-store'
import { DesignPreview } from '@/components/design-preview'
import { ensureDocumentFonts } from '@/lib/fonts/loader'
import { cn } from '@/lib/utils'
import { TEMPLATE_CATEGORIES } from '@/lib/types'
import { customTemplates, deleteTemplate, type CustomTemplate } from '../../../../data/templates'


export function TemplatesPanel() {
  const applyTemplate = useEditorStore((s) => s.applyTemplate)
  const pages = useEditorStore((s) => s.pages)
  const [category, setCategory] = useState('all')
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [preview, setPreview] = useState<TemplateDef | null>(null)
  // v0.17 (Wave 2): user-saved templates + smart-template fill dialog
  const [userTemplates, setUserTemplates] = useState<CustomTemplate[]>([])
  const [fillTarget, setFillTarget] = useState<TemplateDef | null>(null)
  const [fillValues, setFillValues] = useState<Record<string, string>>({})

  useEffect(() => {
    void customTemplates().then(setUserTemplates).catch(() => setUserTemplates([]))
  }, [])

  // brief skeleton on first open
  useEffect(() => {
    const t = setTimeout(() => setLoading(false), 350)
    return () => clearTimeout(t)
  }, [])

  const list = useMemo(
    () =>
      TEMPLATES.filter((t) => {
        const inCat = category === 'all' || t.category === category
        const q = query.trim().toLowerCase()
        const inQuery = !q || t.name.toLowerCase().includes(q) || t.category.toLowerCase().includes(q)
        return inCat && inQuery
      }),
    [category, query]
  )

  const designHasContent = pages.some((p) => p.elements.length > 0)

  /** apply with the smart-fill step when the template declares fields */
  const use = (t: TemplateDef) => {
    if (t.fields?.length) {
      setFillTarget(t)
      setFillValues(Object.fromEntries(t.fields.map((f) => [f.key, f.example])))
      setPreview(null)
      return
    }
    applyTemplate(t)
    setPreview(null)
  }

  const applyFilled = () => {
    if (!fillTarget) return
    applyTemplate({ ...fillTarget, pages: fillTemplateFields(fillTarget.pages, fillValues) })
    setFillTarget(null)
  }

  const applyUserTemplate = (u: CustomTemplate) => {
    applyTemplate({
      slug: `user:${u.id}`,
      name: u.name,
      category: u.category,
      width: u.width,
      height: u.height,
      accent: u.accent,
      pages: u.pages,
    })
  }

  const deleteUserTemplate = async (id: string) => {
    await deleteTemplate(id)
    setUserTemplates((list) => list.filter((t) => t.id !== id))
  }

  return (
    <div className="flex flex-col h-full bg-(--ink-800) text-(--text)">
      <div className="px-4 pt-4 pb-3 border-b border-white/[0.07] shrink-0">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-sm">Templates</h3>
        </div>
        <div className="flex items-center gap-2 h-9 rounded-[2px] bg-white/[0.06] border border-white/10 px-2.5 mt-2.5">
          <Search size={13} className="text-white/40 shrink-0" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="bg-transparent outline-none text-[12px] text-white w-full placeholder:text-white/35"
            placeholder="Search templates"
            aria-label="Search templates"
          />
          {query && (
            <button onClick={() => setQuery('')} aria-label="Clear search" className="text-white/40 hover:text-white">
              <X size={12} />
            </button>
          )}
        </div>
        {/* v0.11.3: single-row swipeable chips — full-bleed scroll under the panel padding */}
        <div className="cv-tabscroll -mx-4 mt-3 flex gap-1.5 overflow-x-auto px-4">
          {[{ id: 'all', label: 'All' }, ...TEMPLATE_CATEGORIES.map((c) => ({ id: c.id, label: c.label }))].map((c) => (
            <button
              key={c.id}
              onClick={() => setCategory(c.id)}
              className={cn(
                'shrink-0 whitespace-nowrap rounded-[2px] px-3 py-1 text-xs font-medium border transition-colors',
                category === c.id ? 'bg-(--accent) text-(--ink-900) border-transparent' : 'border-white/12 text-white/60 hover:border-white/30 hover:text-white'
              )}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto cv-scroll-dark p-4">
        {loading ? (
          <div className="grid grid-cols-2 gap-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="cv-skeleton aspect-[4/5] w-full" />
            ))}
          </div>
        ) : (
          <>
            {/* v0.17 (Wave 2): user-saved templates first */}
            {userTemplates.length > 0 && (
              <>
                <SectionLabel icon={<BookMarked size={11} />}>Saved by you</SectionLabel>
                <div className="grid grid-cols-2 gap-3 mb-5">
                  {userTemplates.map((u) => (
                    <div
                      key={u.id}
                      className="group relative text-left rounded-[2px] overflow-hidden border border-white/10 hover:border-(--accent) transition-all"
                      aria-label={`Your template ${u.name}`}
                    >
                      <button className="block w-full" onClick={() => applyUserTemplate(u)} aria-label={`Use ${u.name}`}>
                        <div className="bg-(--ink-900)" style={{ aspectRatio: `${u.width} / ${u.height}` }}>
                          <LazyPreview page={u.pages[0]} width={u.width} height={u.height} />
                        </div>
                      </button>
                      <div className="px-2 py-1.5 text-[11px] font-medium truncate bg-(--ink-800) text-white/80 flex items-center justify-between">
                        <span className="truncate">{u.name}</span>
                        <button
                          onClick={() => void deleteUserTemplate(u.id)}
                          className="opacity-0 group-hover:opacity-100 text-white/40 hover:text-red-400 shrink-0"
                          aria-label={`Delete template ${u.name}`}
                        >
                          <Trash2 size={11} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
            {list.length ? (
          <div className="grid grid-cols-2 gap-3">
            {list.map((t) => (
              <TemplateCard key={t.slug} t={t} onApply={() => use(t)} onPreview={() => setPreview(t)} />
            ))}
          </div>
        ) : (
          <EmptyState label={`No templates found for “${query}”`} />
        )}
          </>
        )}
      </div>

      {/* v0.17 (Wave 2): smart-template fill dialog */}
      {fillTarget && fillTarget.fields && (
        <>
          <div className="fixed inset-0 z-[75] bg-black/60 backdrop-blur-[2px]" onClick={() => setFillTarget(null)} />
          <div className="fixed z-[76] left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[min(440px,92vw)] max-h-[86vh] overflow-y-auto cv-scroll rounded-[2px] bg-(--ink-800) border border-white/12 p-4">
            <div className="flex items-center justify-between mb-1">
              <span className="text-sm font-bold text-white truncate">{fillTarget.name}</span>
              <button className="text-white/60 hover:text-white" onClick={() => setFillTarget(null)} aria-label="Close">
                <X size={16} />
              </button>
            </div>
            <p className="text-[11px] text-white/50 mb-3">Fill in what should appear on the design.</p>
            <div className="space-y-3">
              {fillTarget.fields.map((f) => (
                <div key={f.key}>
                  <label className="text-[11px] font-semibold text-white/60" htmlFor={`fill-${f.key}`}>{f.label}</label>
                  <input
                    id={`fill-${f.key}`}
                    value={fillValues[f.key] ?? ''}
                    onChange={(e) => setFillValues((v) => ({ ...v, [f.key]: e.target.value }))}
                    maxLength={200}
                    className="mt-1 w-full h-10 rounded-[2px] bg-white/[0.06] border border-white/10 px-3 text-[13px] text-white outline-none focus:border-(--accent) placeholder:text-white/30"
                    placeholder={f.example}
                  />
                </div>
              ))}
            </div>
            <div className="flex items-center justify-between mt-4">
              <span />
              <button className="btn-cv h-9 px-4 text-[13px] flex items-center gap-1.5" onClick={applyFilled}>
                <Check size={14} /> Use this template
              </button>
            </div>
          </div>
        </>
      )}

      {/* full-size preview modal */}
      {preview && (
        <>
          <div className="fixed inset-0 z-[75] bg-black/60 backdrop-blur-[2px]" onClick={() => setPreview(null)} />
          <div className="fixed z-[76] left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[min(520px,92vw)] rounded-[2px] bg-(--ink-800) border border-white/12 p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-white truncate">{preview.name}</span>
                {preview.fields?.length ? (
                  <span className="flex items-center gap-1 text-[10px] font-bold text-(--text-dim) bg-(--accent)/10 border border-(--accent)/25 rounded-[2px] px-2 py-0.5 shrink-0">
                    <Braces size={10} /> {preview.fields.length} fields
                  </span>
                ) : null}
              </div>
              <button className="text-white/60 hover:text-white" onClick={() => setPreview(null)} aria-label="Close preview">
                <X size={16} />
              </button>
            </div>
            <div className="rounded-[2px] overflow-hidden border border-white/10 bg-(--ink-900)" style={{ aspectRatio: `${preview.width} / ${preview.height}` }}>
              <DesignPreview page={preview.pages[0]} width={preview.width} height={preview.height} />
            </div>
            <div className="flex items-center justify-between mt-3">
              <span className="text-[11px] text-white/50">
                {preview.width} × {preview.height} px, {preview.pages.length} {preview.pages.length > 1 ? 'pages' : 'page'}
                {designHasContent && ', replaces your pages'}
              </span>
              <button className="btn-cv h-9 px-4 text-[13px] flex items-center gap-1.5" onClick={() => use(preview)}>
                <Check size={14} /> Use this template
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}

/**
 * v0.7 rendering performance: preview thumbnails mount their Konva stage only
 * when scrolled near the viewport (IntersectionObserver). With a 60+ template
 * library this keeps the panel scroll buttery and the DOM light — only the
 * visible cards pay the canvas cost.
 */
const LazyPreview = memo(function LazyPreview({ page, width, height }: { page: import('@/lib/types').PageData; width: number; height: number }) {
  const ref = useRef<HTMLDivElement>(null)
  // environments without IntersectionObserver (old browsers, tests) render eagerly
  const [visible, setVisible] = useState(() => typeof IntersectionObserver === 'undefined')

  // v0.17 (Wave 2): cards use their own typefaces — load them on demand
  // so thumbnails render true to the design (not in fallback serif)
  useEffect(() => {
    if (visible) ensureDocumentFonts([page])
  }, [visible, page])

  useEffect(() => {
    const el = ref.current
    if (!el || visible) return
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true)
          io.disconnect()
        }
      },
      { rootMargin: '300px 0px' }
    )
    io.observe(el)
    return () => io.disconnect()
  }, [visible])

  return (
    <div ref={ref} className="w-full h-full">
      {visible ? <DesignPreview page={page} width={width} height={height} /> : null}
    </div>
  )
})

const TemplateCard = memo(function TemplateCard({ t, onApply, onPreview }: { t: TemplateDef; onApply: () => void; onPreview: () => void }) {
  return (
    <div
      className="group relative text-left rounded-[2px] overflow-hidden border border-white/10 hover:border-(--accent) transition-all"
      aria-label={`Template ${t.name}`}
    >
      <button className="block w-full" onClick={onPreview} aria-label={`Preview ${t.name}`}>
        <div className="bg-(--ink-900)" style={{ aspectRatio: `${t.width} / ${t.height}` }}>
          <LazyPreview page={t.pages[0]} width={t.width} height={t.height} />
        </div>
      </button>
      {/* v0.7: premium quality badge — a label, never a paywall */}
      {t.badge === 'premium' && (
        <span className="absolute top-1.5 left-1.5 flex items-center gap-1 text-[9px] font-bold text-(--warn) bg-black/70  border border-(--warn)/30 rounded-[2px] px-1.5 py-0.5 pointer-events-none">
          <Gem size={9} /> PREMIUM
        </span>
      )}
      <div className="px-2 py-1.5 text-[11px] font-medium truncate bg-(--ink-800) text-white/80 flex items-center justify-between">
        <span className="truncate">{t.name}</span>
      </div>
      <div className="absolute inset-x-0 bottom-9 p-1.5 opacity-0 group-hover:opacity-100 transition-opacity bg-(--accent)">
        <button
          onClick={onApply}
          className="w-full h-8 rounded-[2px] bg-(--accent) hover:bg-(--accent) text-(--ink-900) text-[11px] font-bold transition-colors"
          aria-label={`Use ${t.name}`}
        >
          Apply
        </button>
      </div>
    </div>
  )
})

function SectionLabel({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <h4 className="flex items-center gap-1.5 text-[11px] font-bold text-white/45 uppercase tracking-wide mb-2.5">
      {icon} {children}
    </h4>
  )
}

function EmptyState({ label }: { label: string }) {
  return (
    <div className="flex flex-col items-center py-10 text-white/35">
      <Search size={26} strokeWidth={1.4} />
      <p className="text-xs mt-2.5 text-center">{label}</p>
      <p className="text-[11px] mt-1 text-white/25">Try “story”, “poster” or “logo”</p>
    </div>
  )
}
