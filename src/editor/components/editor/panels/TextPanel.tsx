import { useEffect } from 'react'
import { Heading1, Heading2, Type as TypeIcon, Plus, Sparkles, BookMarked } from 'lucide-react'
import { addText, addTextStyled } from '../add-element'
import { FONT_STYLES } from '@/lib/editor-utils'
import { ensureFontLoaded } from '@/lib/fonts/loader'
import { useEditorStore } from '@/store/editor-store'
import { PanelShell } from './panel-shell'

export function TextPanel() {
  const brand = useEditorStore((s) => s.brand)
  // The previews render in their own fonts, so make sure those are loaded.
  useEffect(() => { for (const f of FONT_STYLES) { ensureFontLoaded(f.heading.family); ensureFontLoaded(f.body.family) } }, [])

  return (
    <PanelShell title="Text" subtitle="Click to add. Style it from the toolbar above the design.">
            <button
        onClick={() => addText('body')}
        className="w-full h-11 rounded-[2px] bg-(--accent) hover:bg-(--accent) text-(--ink-900) text-[14px] font-semibold flex items-center justify-center gap-2 transition-colors mt-1 shadow-(--accent)/25"
        aria-label="Add a text box"
      >
        <Plus size={16} /> Add a text box
      </button>


      <div className="space-y-2 mt-5">
        <button
          onClick={() => addText('heading')}
          className="w-full rounded-[2px] border border-white/10 bg-white/[0.03] px-4 py-4 hover:border-(--accent) hover:bg-(--accent)/10 transition-all flex items-center gap-3"
          aria-label="Add a heading"
        >
          <Heading1 size={20} className="text-white/50" />
          <span style={{ fontFamily: 'Bricolage Grotesque', fontWeight: 800, fontSize: 22 }} className="leading-none text-white">Add a heading</span>
        </button>
        <button
          onClick={() => addText('subheading')}
          className="w-full rounded-[2px] border border-white/10 bg-white/[0.03] px-4 py-4 hover:border-(--accent) hover:bg-(--accent)/10 transition-all flex items-center gap-3"
          aria-label="Add a subheading"
        >
          <Heading2 size={18} className="text-white/50" />
          <span style={{ fontFamily: 'Inter', fontWeight: 700, fontSize: 19 }} className="leading-none text-white">Add a subheading</span>
        </button>
        <button
          onClick={() => addText('body')}
          className="w-full rounded-[2px] border border-white/10 bg-white/[0.03] px-4 py-4 hover:border-(--accent) hover:bg-(--accent)/10 transition-all flex items-center gap-3"
          aria-label="Add body text"
        >
          <TypeIcon size={16} className="text-white/50" />
          <span style={{ fontFamily: 'Inter', fontSize: 15 }} className="leading-none text-white/90">Add body text</span>
        </button>
      </div>

      <h4 className="mt-6 mb-3 text-xs font-semibold text-white/50 uppercase tracking-wide">Font pairings</h4>
      <div className="grid grid-cols-2 gap-3">
        {FONT_STYLES.map((style) => (
          <button
            key={style.id}
            onClick={() => {
              addTextStyled({
                text: style.name,
                fontFamily: style.heading.family,
                bold: style.heading.weight >= 700,
                fontSize: 72,
                width: 700,
              })
              addTextStyled({
                text: 'With body text underneath.',
                fontFamily: style.body.family,
                bold: false,
                fontSize: 30,
                width: 620,
                y: undefined,
              })
            }}
            className="rounded-[2px] border border-white/10 bg-white/[0.03] p-4 hover:border-(--accent) hover:bg-(--accent)/10 transition-all text-left"
            aria-label={`Add pairing ${style.name}`}
          >
            <div
              style={{ fontFamily: style.heading.family, fontWeight: style.heading.weight, fontSize: 22, lineHeight: 1.15 }}
              className="truncate text-white"
            >
              {style.name.split(' ')[0]}
            </div>
            <div
              style={{ fontFamily: style.body.family, fontWeight: style.body.weight, fontSize: 13, lineHeight: 1.4 }}
              className="mt-1 text-white/55 truncate"
            >
              Sample body text
            </div>
          </button>
        ))}
      </div>

      {/* brand kit section */}
      <div className="mt-6 rounded-[2px] border border-white/10 overflow-hidden">
        <div className="flex items-center gap-1.5 px-3 py-2.5 bg-white/[0.04]">
          <BookMarked size={13} className="text-white/60" />
          <span className="text-[11px] font-bold uppercase tracking-wide text-white/70">Brand kit</span>
        </div>
        <div className="p-3 flex items-center gap-3">
          <span
            className="text-white truncate"
            style={{ fontFamily: brand.headingFont, fontWeight: 800, fontSize: 18 }}
          >
            {brand.headingFont}
          </span>
          <span className="text-white/40 text-[11px]">+ body font</span>
          <button
            className="ml-auto h-8 px-3 rounded-[2px] bg-white/10 hover:bg-(--accent) text-[11px] font-semibold text-white transition-colors shrink-0"
            onClick={() => {
              addTextStyled({ text: 'Heading in brand font', fontFamily: brand.headingFont, bold: true, fontSize: 64, width: 700 })
              addTextStyled({ text: 'With body text underneath.', fontFamily: brand.bodyFont, fontSize: 26, width: 620 })
            }}
            aria-label="Add brand fonts"
          >
            Use
          </button>
        </div>
      </div>
    </PanelShell>
  )
}
