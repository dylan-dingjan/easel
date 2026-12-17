import { useEffect, useState } from 'react'
import { Eye, Loader2, Trash2 } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { DesignPreview } from '@/components/design-preview'
import { useEditorStore } from '@/store/editor-store'
import { toast } from '@/hooks/use-toast'
import type { PageData } from '@/lib/types'
import { pageSize } from '@/lib/editor-utils'
import { cn } from '@/lib/utils'
import { readVersionContent } from '../../../data/designs'

const timestamp = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

/** Version history: save with a name, preview, restore and delete. */
export function VersionHistoryDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const versions = useEditorStore((s) => s.versions)
  const designId = useEditorStore((s) => s.designId)
  const [label, setLabel] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [preview, setPreview] = useState<{ id: string; pages: PageData[] } | null>(null)

  // Autosave also creates versions without the store knowing, so reload on every open.
  useEffect(() => { if (open) useEditorStore.getState().reloadVersions() }, [open])

  const run = async (key: string, task: () => Promise<void>, errorTitle: string) => {
    if (busy) return
    setBusy(key)
    try { await task() } catch (e) { console.error(errorTitle, e); toast({ title: errorTitle, description: 'Please try again.', variant: 'destructive' }) }
    setBusy(null)
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) setPreview(null); onOpenChange(o) }}>
      <DialogContent className={cn('max-h-[calc(100dvh-2rem)] grid-rows-[auto_auto_1fr]', preview ? 'sm:max-w-3xl' : 'sm:max-w-md')}>
        <DialogHeader>
          <DialogTitle>Version history</DialogTitle>
          <DialogDescription>While you work, a version is saved about every ten minutes. Restoring never loses work: your current state is saved first.</DialogDescription>
        </DialogHeader>
        <form className="flex gap-2" onSubmit={(e) => {
          e.preventDefault()
          void run('new', async () => { await useEditorStore.getState().saveVersion(label); setLabel(''); toast({ title: 'Version saved' }) }, "Couldn't save version")
        }}>
          <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Name, for example: sent for review" maxLength={60} aria-label="Version name"
            className="flex-1 min-w-0 h-10 rounded-[2px] !bg-white/[0.06] border border-white/10 !px-3 text-[13px] outline-none focus:border-(--accent) placeholder:text-white/40" />
          <Button type="submit" className="btn-cv h-10" disabled={busy !== null}>{busy === 'new' && <Loader2 className="animate-spin" />} Save</Button>
        </form>
        <div className={cn('min-h-0 overflow-y-auto cv-scroll', preview && 'grid sm:grid-cols-[1fr_300px] gap-4')}>
          {preview && (
            <div className="space-y-3 sm:max-h-[60vh] sm:overflow-y-auto cv-scroll">
              {preview.pages.map((p) => {
                const v = versions.find((x) => x.id === preview.id)
                const m = pageSize(p, v?.width ?? 1080, v?.height ?? 1080)
                return <div key={p.id} className="w-full mx-auto" style={{ aspectRatio: `${m.width} / ${m.height}`, maxHeight: 420, maxWidth: (420 * m.width) / m.height }}><DesignPreview page={p} width={m.width} height={m.height} /></div>
              })}
            </div>
          )}
          <div>
            {versions.length === 0 && <p className="text-[13px] text-white/60 py-6">No versions yet. Save one before a big change.</p>}
            {versions.map((v) => (
              <div key={v.id} className={cn('flex items-center gap-1 border-b border-white/10 py-2', preview?.id === v.id && 'bg-white/5')}>
                <div className="flex-1 min-w-0 px-1">
                  <div className={cn('text-[13px] truncate', !v.auto && 'font-semibold')}>{v.label}</div>
                  <div className="text-[11px] text-white/55">{timestamp.format(v.at)}, {v.pageCount} {v.pageCount === 1 ? 'page' : 'pages'}</div>
                </div>
                <Button variant="ghost" size="icon" aria-label={`Preview ${v.label}`} title="Preview" disabled={busy !== null}
                  onClick={() => void run(v.id, async () => { if (designId) setPreview({ id: v.id, pages: await readVersionContent(designId, v.id) }) }, "Couldn't load version")}>
                  {busy === v.id ? <Loader2 className="animate-spin" /> : <Eye />}
                </Button>
                <Button variant="ghost" size="sm" disabled={busy !== null}
                  onClick={() => void run(v.id, async () => { await useEditorStore.getState().restoreVersion(v.id); toast({ title: 'Version restored' }); onOpenChange(false) }, "Couldn't restore version")}>Restore</Button>
                <Button variant="ghost" size="icon" aria-label={`Delete ${v.label}`} title="Delete" disabled={busy !== null}
                  onClick={() => { if (window.confirm(`Delete version "${v.label}"?`)) void run(v.id, () => useEditorStore.getState().deleteVersion(v.id), "Couldn't delete version") }}><Trash2 /></Button>
              </div>
            ))}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
