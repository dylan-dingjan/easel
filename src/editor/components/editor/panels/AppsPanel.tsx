import { useState } from 'react'
import { PanelShell } from './panel-shell'
import { APPS, type EditorApp } from '../apps/registry'

/** Small tools: charts, QR codes, icons, stickers and more. */
export function AppsPanel() {
  const [open, setOpen] = useState<EditorApp | null>(null)
  return (
    <PanelShell title="Apps" subtitle={open?.desc}>
      {open ? (
        <open.content onClose={() => setOpen(null)} />
      ) : (
        <div className="grid grid-cols-2 gap-2.5">
          {APPS.map((app) => (
            <button
              key={app.id}
              onClick={() => setOpen(app)}
              className="rounded-[2px] border border-white/10 !p-3 hover:border-(--accent) transition-colors flex flex-col text-left"
            >
              <app.icon size={20} className="text-white/70" />
              <span className="mt-3 text-[13px] font-semibold">{app.name}</span>
              <span className="text-[11px] text-white/50 leading-snug mt-0.5">{app.desc}</span>
            </button>
          ))}
        </div>
      )}
    </PanelShell>
  )
}
