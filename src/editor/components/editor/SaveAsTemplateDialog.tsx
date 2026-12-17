import { useEffect, useState } from 'react'
import { BookMarked, Loader2 } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useEditorStore } from '@/store/editor-store'
import { toast } from '@/hooks/use-toast'
import { TEMPLATE_CATEGORIES } from '@/lib/types'
import { cn } from '@/lib/utils'
import { saveCustomTemplate } from '../../../data/templates'
import { readDesignRow } from '../../../data/designs'
import { isPhotoSlot } from '../../../data/quick'

export function SaveAsTemplateDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open ? <SaveAsTemplateForm onOpenChange={onOpenChange} /> : null}
    </Dialog>
  )
}

function SaveAsTemplateForm({ onOpenChange }: { onOpenChange: (open: boolean) => void }) {
  const state0 = useEditorStore.getState()
  const [name, setName] = useState(state0.designName || 'My template')
  const [category, setCategory] = useState('social')
  const [saving, setSaving] = useState(false)
  const hasPhotos = state0.pages.some((p) => p.elements.some((e) => isPhotoSlot(e) && !!(e as { src?: string }).src))
  const [stripPhotos, setStripPhotos] = useState(true)
  // Opened via "Customize" in Templates: then updating the original is what you want.
  const [sourceTemplate, setSourceTemplate] = useState<string | null>(null)
  const [updateExisting, setUpdateExisting] = useState(true)
  useEffect(() => {
    if (state0.designId) void readDesignRow(state0.designId).then((r) => setSourceTemplate(r?.templateId ?? null)).catch(() => undefined)
  }, [state0.designId])
  const sizeLabel = `${state0.width} × ${state0.height} px · ${state0.pages.length} ${state0.pages.length > 1 ? 'pages' : 'page'}`
  // derive an accent from the first strong fill on the current page
  const strongFill = state0.pages[state0.currentPage]?.elements.find(
    (e) => typeof (e as { fill?: string }).fill === 'string' && !['#FFFFFF', '#ffffff', '#00000000', 'transparent'].includes((e as { fill: string }).fill)
  ) as { fill?: string } | undefined
  const [accent, setAccent] = useState(/^#[0-9a-fA-F]{6}$/.test(strongFill?.fill ?? '') ? (strongFill?.fill as string) : '#FF5A1F')

  const save = async () => {
    const state = useEditorStore.getState()
    if (!state.pages.some((p) => p.elements.length)) {
      toast({ title: 'Nothing to save, the design is empty', variant: 'destructive' })
      return
    }
    setSaving(true)
    try {
      await saveCustomTemplate({
        id: sourceTemplate && updateExisting ? sourceTemplate : null, emptyPhotos: hasPhotos && stripPhotos,
        name: name.trim() || 'My template', category, accent,
        width: state.width, height: state.height, pages: state.pages,
      })
      toast({ title: `Saved ${name.trim() || 'My template'} as a template`, description: "You'll find it under Quick and in Templates." })
      onOpenChange(false)
    } catch (err) {
      toast({ title: err instanceof Error ? err.message : 'Save failed', variant: 'destructive' })
    } finally {
      setSaving(false)
    }
  }

  return (
      <DialogContent className="rounded-[2px] sm:max-w-sm bg-(--ink-800) border-white/10 text-white">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <BookMarked size={16} className="text-(--text-dim)" /> Save as template
          </DialogTitle>
          <DialogDescription className="text-white/55">
            A copy of this design is added to your templates. The original stays unchanged.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div>
            <label className="text-sm font-medium" htmlFor="tpl-name">Template name</label>
            <Input
              id="tpl-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={80}
              className="mt-1 bg-white/[0.06] border-white/10 text-white [color-scheme:dark]"
              placeholder="My template"
            />
          </div>
          <div>
            <span className="text-sm font-medium">Category</span>
            <div className="flex gap-1.5 flex-wrap mt-1.5">
              {TEMPLATE_CATEGORIES.map((c) => (
                <button
                  key={c.id}
                  onClick={() => setCategory(c.id)}
                  className={cn(
                    'rounded-[2px] px-3 py-1 text-xs font-medium border transition-colors',
                    category === c.id ? 'bg-(--accent) text-(--ink-900) border-transparent' : 'border-white/12 text-white/60 hover:text-white'
                  )}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium">Color</span>
            <input
              type="color"
              value={accent}
              onChange={(e) => setAccent(e.target.value)}
              className="h-8 w-12 rounded-[2px] border border-white/15 cursor-pointer bg-transparent"
              aria-label="Card color"
            />
            <span className="text-xs text-white/40">{sizeLabel}</span>
          </div>
        </div>

        {(hasPhotos || sourceTemplate) && (
          <div className="space-y-2 text-sm">
            {sourceTemplate && (
              <label className="flex items-center gap-2 min-h-9">
                <input type="checkbox" className="accent-(--accent)" checked={updateExisting} onChange={(e) => setUpdateExisting(e.target.checked)} /> Update the existing template
              </label>
            )}
            {hasPhotos && (
              <label className="flex items-center gap-2 min-h-9">
                <input type="checkbox" className="accent-(--accent)" checked={stripPhotos} onChange={(e) => setStripPhotos(e.target.checked)} /> Remove photos, keep only the frames
              </label>
            )}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" className="border-white/15 bg-transparent text-white hover:bg-white/10 hover:text-white" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button className="btn-cv" onClick={() => void save()} disabled={saving || !name.trim()}>
            {saving ? <Loader2 size={14} className="animate-spin" /> : <BookMarked size={14} />} Save template
          </Button>
        </DialogFooter>
    </DialogContent>
  )
}
