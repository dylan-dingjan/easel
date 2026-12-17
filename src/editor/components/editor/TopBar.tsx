import { useState } from 'react'
import { ArrowLeft, Presentation, ChevronDown, Undo2, Redo2, Download, Cloud, CloudOff, Check, Loader2, Ruler, History, Scaling, Zap, MousePointer2, Brush, Eye, BookMarked, CalendarClock, Keyboard, Layers, PaintBucket } from 'lucide-react'
import { useEditorStore } from '@/store/editor-store'
import { interactionMode } from '@/lib/editor-utils'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import { toast } from '@/hooks/use-toast'
import { ExportDialog } from './ExportDialog'
import { ResizeDialog } from './ResizeDialog'
import { VersionHistoryDialog } from './VersionHistoryDialog'
import { SaveAsTemplateDialog } from './SaveAsTemplateDialog'
import { RetentionDialog } from '../../../ui/RetentionDialog'
import { readDesignRow, setRetention } from '../../../data/designs'
import type { Retention } from '../../../data/retention'
import { ContextToolbar } from './PropertiesBar'

/** The top bar, with the toolbar for the selected element (or the page) below it. */
export function TopBar({ onClose, onSave, onShortcuts }: { onClose: () => void; onSave: () => Promise<void>; onShortcuts: () => void }) {
  const designId = useEditorStore((s) => s.designId)
  const [retention, setRetentionState] = useState<Retention>(null)
  const name = useEditorStore((s) => s.designName)
  const rename = useEditorStore((s) => s.rename)
  const undo = useEditorStore((s) => s.undo)
  const redo = useEditorStore((s) => s.redo)
  const canUndo = useEditorStore((s) => s.past.length > 0)
  const canRedo = useEditorStore((s) => s.future.length > 0)
  const dirty = useEditorStore((s) => s.dirty)
  const saving = useEditorStore((s) => s.saving)
  const savedAt = useEditorStore((s) => s.savedAt)
  const editingMode = useEditorStore((s) => s.editingMode)
  const setEditingMode = useEditorStore((s) => s.setEditingMode)
  const tool = useEditorStore((s) => s.tool)
  const setTool = useEditorStore((s) => s.setTool)
  const selectedIds = useEditorStore((s) => s.selectedIds)
  const showRulers = useEditorStore((s) => s.showRulers)
  const toggleRulers = useEditorStore((s) => s.toggleRulers)
  const animateOpen = useEditorStore((s) => s.animateOpen)
  const panel = useEditorStore((s) => s.panel)
  const setPanel = useEditorStore((s) => s.setPanel)
  const toggleAnimate = useEditorStore((s) => s.toggleAnimate)
  const setPresentOpen = useEditorStore((s) => s.setPresentOpen)

  const [dialog, setDialog] = useState<'export' | 'resize' | 'versions' | 'retention' | 'template' | null>(null)
  const toggle = (name: typeof dialog) => (open: boolean) => setDialog(open ? name : null)

  const item = 'h-10 px-3 rounded-[2px] text-white/90 hover:bg-white/10 hover:text-white transition-colors text-sm font-medium flex items-center gap-1.5 select-none shrink-0'
  const roundBtn = 'rounded-[2px] text-white/90 hover:bg-white/10 hover:text-white'
  const mode = interactionMode(editingMode, tool)
  const hasSelection = selectedIds.length > 0
  const offline = dirty && !saving && typeof navigator !== 'undefined' && !navigator.onLine

  return (
    <>
    <header className="h-14 flex items-center gap-1 px-2 sm:px-3 z-40 shrink-0 bg-(--ink-700) border-b border-(--hairline)">
      <Button variant="ghost" size="icon" className={cn(roundBtn, 'shrink-0')} onClick={onClose} aria-label="Back to designs" title="Back to designs">
        <ArrowLeft size={19} />
      </Button>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button className={item} aria-label="Design menu">
            File <ChevronDown size={12} className="opacity-70" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-60">
          <DropdownMenuItem className="gap-2" onClick={() => setPresentOpen(true)}><Presentation size={15} /> Present</DropdownMenuItem>
          <DropdownMenuItem className="gap-2" onClick={() => setDialog('export')}><Download size={15} /> Download</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem className="gap-2" onClick={() => void onSave()}><Cloud size={15} /> Save now</DropdownMenuItem>
          <DropdownMenuItem className="gap-2" onClick={() => setDialog('versions')}><History size={15} /> Version history</DropdownMenuItem>
          <DropdownMenuItem className="gap-2" onClick={() => setDialog('resize')}><Scaling size={15} /> Resize</DropdownMenuItem>
          <DropdownMenuItem className="gap-2" onClick={() => setDialog('template')}><BookMarked size={15} /> Save as template</DropdownMenuItem>
          <DropdownMenuItem className="gap-2" onClick={() => { if (designId) void readDesignRow(designId).then((r) => { setRetentionState(r?.keepUntil); setDialog('retention') }).catch(() => toast({ title: "Couldn't load the design", variant: 'destructive' })) }}><CalendarClock size={15} /> Retention period</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem className="gap-2" onClick={toggleAnimate}><Zap size={15} /> Animations</DropdownMenuItem>
          <DropdownMenuItem className="gap-2" onClick={toggleRulers}><Ruler size={15} /> {showRulers ? 'Hide rulers' : 'Show rulers'}</DropdownMenuItem>
          <DropdownMenuItem className="gap-2" onClick={onShortcuts}><Keyboard size={15} /> Keyboard shortcuts</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <input
        value={name}
        onChange={(e) => rename(e.target.value)}
        onBlur={() => void onSave()}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        className="flex-1 sm:flex-none text-sm font-semibold !px-2 h-10 rounded-[2px] hover:bg-white/10 focus:bg-white/10 outline-none min-w-0 w-20 sm:w-56 truncate placeholder:text-white/50"
        aria-label="Design name"
        maxLength={80}
        placeholder="Untitled design"
      />

      <div className="ml-auto flex items-center gap-0.5 sm:gap-1 shrink-0">
        <span aria-live="polite" data-testid="save-status" className="inline-flex items-center gap-1.5 text-xs text-white/60 shrink-0 px-1" title={saving ? 'Saving' : dirty ? 'Not saved yet' : 'All changes saved'}>
          {saving ? <Loader2 size={14} className="animate-spin" /> : offline ? <CloudOff size={14} className="text-(--warn)" /> : dirty ? <Cloud size={14} /> : savedAt ? <Check size={14} /> : null}
          <span className="hidden xl:inline">{saving ? 'Saving…' : offline ? 'Offline' : dirty ? 'Not saved yet' : savedAt ? 'Saved' : ''}</span>
        </span>
        <Button variant="ghost" size="icon" className={roundBtn} onClick={undo} disabled={!canUndo} aria-label="Undo" title="Undo (⌘Z)"><Undo2 size={17} /></Button>
        <Button variant="ghost" size="icon" className={cn(roundBtn, 'hidden min-[400px]:inline-flex')} onClick={redo} disabled={!canRedo} aria-label="Redo" title="Redo (⇧⌘Z)"><Redo2 size={17} /></Button>
        <button className={cn(item, 'hidden sm:flex')} onClick={() => setPresentOpen(true)}><Presentation size={15} /> <span className="hidden lg:inline">Present</span></button>
        <Button size="sm" className="btn-cv h-10 px-3 sm:px-4 gap-1.5" onClick={() => setDialog('export')} aria-label="Download">
          <Download size={16} /> <span className="hidden sm:inline">Download</span>
        </Button>
      </div>

      <ExportDialog open={dialog === 'export'} onOpenChange={toggle('export')} />
      <ResizeDialog open={dialog === 'resize'} onOpenChange={toggle('resize')} />
      <VersionHistoryDialog open={dialog === 'versions'} onOpenChange={toggle('versions')} />
      <RetentionDialog open={dialog === 'retention'} name={name} value={retention} onClose={() => setDialog(null)} onSave={(b) => setRetention(designId!, b)} />
      <SaveAsTemplateDialog open={dialog === 'template'} onOpenChange={toggle('template')} />
    </header>
    {/* Always its own row, even without a selection: otherwise the design jumps on every click. */}
    <div className="hidden md:flex h-12 items-center gap-1 px-3 shrink-0 bg-(--ink-800) border-b border-(--hairline)" data-testid="toolbar">
      {hasSelection ? (
        <ContextToolbar />
      ) : (
        <>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className={cn(item, 'hidden sm:flex')} aria-label="Mode">
                {mode === 'viewing' ? <Eye size={14} /> : mode === 'draw' ? <Brush size={14} /> : <MousePointer2 size={14} />}
                {mode === 'viewing' ? 'Viewing' : mode === 'draw' ? 'Drawing' : 'Editing'} <ChevronDown size={12} className="opacity-70" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-44">
              <DropdownMenuItem className="gap-2" onClick={() => { setEditingMode('editing'); setTool('select') }}><MousePointer2 size={15} /> Editing</DropdownMenuItem>
              <DropdownMenuItem className="gap-2" onClick={() => { setEditingMode('editing'); setTool('draw') }}><Brush size={15} /> Drawing</DropdownMenuItem>
              <DropdownMenuItem className="gap-2" onClick={() => setEditingMode('viewing')}><Eye size={15} /> View only</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <button className={item} onClick={() => setDialog('resize')}><Scaling size={14} /> Resize</button>
          <button className={cn(item, panel === 'background' && 'bg-white/10')} onClick={() => setPanel(panel === 'background' ? null : 'background')}><PaintBucket size={14} /> Background</button>
          <button className={cn(item, panel === 'layers' && 'bg-white/10')} onClick={() => setPanel(panel === 'layers' ? null : 'layers')}><Layers size={14} /> Layers</button>
          <button className={cn(item, animateOpen && 'bg-white/10')} onClick={toggleAnimate} aria-pressed={animateOpen}><Zap size={14} /> Animations</button>
        </>
      )}
    </div>
    </>
  )
}
