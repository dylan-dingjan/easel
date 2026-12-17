import { BarChart3, QrCode, Smile, Shapes, Palette, Type, ImageIcon } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

/** The small tools in the Apps panel. Each one is a standalone component. */
export interface EditorApp {
  id: string
  name: string
  desc: string
  icon: LucideIcon
  color: string
  content: React.ComponentType<AppPanelProps>
}

export interface AppPanelProps {
  /** ask the host panel to close this app (back to grid) */
  onClose: () => void
}

// apps are imported lazily below to keep this file lean
import { ChartsApp } from './ChartsApp'
import { QRApp } from './QRApp'
import { IconsApp } from './IconsApp'
import { IllustrationsApp } from './IllustrationsApp'
import { PaletteApp } from './PaletteApp'
import { LoremApp } from './LoremApp'
import { StickersApp } from './StickersApp'

export const APPS: EditorApp[] = [
  { id: 'charts', name: 'Charts', desc: 'Bars, lines, donuts and scatter plots', icon: BarChart3, color: 'var(--ink-500)', content: ChartsApp },
  { id: 'qr', name: 'QR code', desc: 'Turn a link or text into a QR code', icon: QrCode, color: 'var(--ink-500)', content: QRApp },
  { id: 'icons', name: 'Icons', desc: 'More than 200,000 icons', icon: Shapes, color: 'var(--ink-500)', content: IconsApp },
  { id: 'illustrations', name: 'Illustrations', desc: 'Hand-drawn art in six themes', icon: ImageIcon, color: 'var(--ink-500)', content: IllustrationsApp },
  { id: 'palette', name: 'Color palette', desc: 'Colors that go well together', icon: Palette, color: 'var(--ink-500)', content: PaletteApp },
  { id: 'lorem', name: 'Placeholder text', desc: 'Sample copy for a draft', icon: Type, color: 'var(--ink-500)', content: LoremApp },
  { id: 'stickers', name: 'Stickers', desc: 'Stickers and emoji', icon: Smile, color: 'var(--ink-500)', content: StickersApp },
]

/** shared small header shown inside an open app */
export function AppHeader({ icon: Icon, title, onClose, children }: { icon: LucideIcon; title: string; onClose: () => void; children?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2 mb-3.5">
      <Icon size={15} className="text-(--text-dim) shrink-0" />
      <span className="text-[13px] font-bold text-white">{title}</span>
      <button className="ml-auto text-[11px] text-white/50 hover:text-white" onClick={onClose}>
        Back to apps
      </button>
      {children}
    </div>
  )
}
