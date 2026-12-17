import { useState } from 'react'
import { Check, Loader2 } from 'lucide-react'
import { useEditorStore } from '@/store/editor-store'
import { magicRelayoutPages } from '@/lib/magic'
import { FORMAT_GROUPS, SIZE_FORMATS, MAX_SIDE, MIN_SIDE, formatSizeLabel } from '@/lib/sizes'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { toast } from '@/hooks/use-toast'
import { createDesign } from '../../../data/designs'

/** Resize a design, or make copies of it in other sizes. */
export function ResizeDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const width = useEditorStore((s) => s.width)
  const height = useEditorStore((s) => s.height)
  const pages = useEditorStore((s) => s.pages)
  const name = useEditorStore((s) => s.designName)
  const resizeDesign = useEditorStore((s) => s.resizeDesign)
  const [custom, setCustom] = useState({ w: '', h: '' })
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [busy, setBusy] = useState(false)

  const selected = SIZE_FORMATS.filter((f) => selectedIds.includes(f.id))

  const resizeTo = (w: number, h: number) => {
    useEditorStore.getState().autoVersion('resize')
    resizeDesign(w, h)
    toast({ title: `Size is now ${w} × ${h} px`, description: 'The previous state is in the version history.' })
    onOpenChange(false)
  }

  const applyCustom = () => {
    const w = parseInt(custom.w, 10)
    const h = parseInt(custom.h, 10)
    if (!(w >= MIN_SIDE && h >= MIN_SIDE && w <= MAX_SIDE && h <= MAX_SIDE)) {
      toast({ title: `Choose a size between ${MIN_SIDE} and ${MAX_SIDE} px`, variant: 'destructive' })
      return
    }
    resizeTo(w, h)
  }

  const makeCopies = async () => {
    setBusy(true)
    let made = 0
    for (const f of selected) {
      try {
        await createDesign({ name: `${name} (${f.label})`, width: f.width, height: f.height, pages: magicRelayoutPages(pages, width, height, f.width, f.height) })
        made += 1
      } catch (e) { console.error('Copy failed', e) }
    }
    setBusy(false)
    if (made < selected.length) toast({ title: `${made} of ${selected.length} copies created`, description: "The rest couldn't be created.", variant: 'destructive' })
    else toast({ title: made === 1 ? 'Copy created' : `${made} copies created`, description: "You'll find them with your designs." })
    if (made) onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[calc(100dvh-2rem)] grid-rows-[auto_1fr_auto]">
        <DialogHeader>
          <DialogTitle>Resize</DialogTitle>
          <DialogDescription>Choose one or more sizes. Everything on the page moves and scales along.</DialogDescription>
        </DialogHeader>
        <div className="space-y-5 overflow-y-auto cv-scroll pr-1 min-h-0">
          {FORMAT_GROUPS.map((g) => (
            <div key={g.id}>
              <h3 className="text-[12px] font-semibold text-white/60 mb-2">{g.label}</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {g.sizes.map((f) => {
                  const is = selectedIds.includes(f.id)
                  return (
                    <button
                      key={f.id} aria-pressed={is}
                      onClick={() => setSelectedIds((l) => (is ? l.filter((x) => x !== f.id) : [...l, f.id]))}
                      className={cn('flex items-center gap-2.5 border !px-3 !py-2 text-left rounded-[2px]', is ? 'border-(--accent) bg-(--accent)/10' : 'border-white/10 hover:bg-white/5')}
                    >
                      <span className={cn('w-4 h-4 border rounded-[2px] flex items-center justify-center shrink-0', is ? 'bg-(--accent) border-(--accent) text-(--ink-900)' : 'border-white/30')}>{is && <Check size={12} strokeWidth={3} />}</span>
                      <span className="min-w-0">
                        <span className="block text-[13px] font-medium truncate">{f.label}</span>
                        <span className="block text-[11px] text-white/55">{formatSizeLabel(f)}{f.width === width && f.height === height ? ', current' : ''}</span>
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          ))}
          <div>
            <h3 className="text-[12px] font-semibold text-white/60 mb-2">Custom size in pixels</h3>
            <div className="flex items-center gap-2">
              <Input inputMode="numeric" placeholder="Width" aria-label="Width" value={custom.w} onChange={(e) => setCustom((c) => ({ ...c, w: e.target.value.replace(/\D/g, '') }))} className="h-10" />
              <span className="text-white/40">×</span>
              <Input inputMode="numeric" placeholder="Height" aria-label="Height" value={custom.h} onChange={(e) => setCustom((c) => ({ ...c, h: e.target.value.replace(/\D/g, '') }))} className="h-10" />
              <Button variant="outline" className="h-10" onClick={applyCustom}>Apply</Button>
            </div>
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" className="h-11 flex-1" disabled={selected.length !== 1 || busy} onClick={() => resizeTo(selected[0].width, selected[0].height)}>Resize this design</Button>
          <Button className="btn-cv h-11 flex-1" disabled={!selected.length || busy} onClick={() => void makeCopies()}>
            {busy && <Loader2 size={15} className="animate-spin" />} {selected.length > 1 ? `Create ${selected.length} copies` : 'Create copy'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
