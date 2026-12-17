import { useCallback, useEffect, useRef, useState } from 'react'
import { X, Keyboard } from 'lucide-react'
import { useEditorStore, type PanelId } from '@/store/editor-store'
import { readPastedElements, capturePastedImage, fileFromClipboard } from '@/lib/clipboard/system-clipboard'
import { TopBar } from './TopBar'
import { LeftRail } from './LeftRail'
import { ContextToolbar } from './PropertiesBar'
import { MobilePropsSheet } from './MobilePropsSheet'
import { PageBar } from './PageBar'
import { ZoomControls } from './ZoomControls'
import { Presentation } from './Presentation'
import { TemplatesPanel } from './panels/TemplatesPanel'
import { ElementsPanel } from './panels/ElementsPanel'
import { TextPanel } from './panels/TextPanel'
import { UploadsPanel } from './panels/UploadsPanel'
import { PhotosPanel } from './panels/PhotosPanel'
import { AudioPanel } from './panels/AudioPanel'
import { BrandPanel } from './panels/BrandPanel'
import { ToolsPanel } from './panels/ToolsPanel'
import { AppsPanel } from './panels/AppsPanel'
import { BackgroundPanel } from './panels/BackgroundPanel'
import { LayersPanel } from './panels/LayersPanel'
import { captureThumbnail, canvasBridge } from './canvas/canvas-bridge'
import { CropDialog } from './CropDialog'
import { useIsMobile } from '@/hooks/use-mobile'
import { AnimatePanel } from './AnimatePanel'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { toast } from '@/hooks/use-toast'
import type { ImageElement } from '@/lib/types'
import { ensureDocumentFonts } from '@/lib/fonts/loader'
import { lazyComponent } from '@/lib/lazyComponent'
import { putDoc } from '@/lib/collab/offline-store'
import { saveDesign } from '../../../data/designs'
import type { OpenedDesign } from '../../../data/open'

const CanvasStage = lazyComponent(() => import('./canvas/CanvasStage'))

const PANEL_TITLES: Record<Exclude<PanelId, null>, string> = {
  templates: 'Templates',
  elements: 'Elements',
  text: 'Text',
  brand: 'Brand kit',
  uploads: 'Uploads',
  photos: 'Photos',
  audio: 'Audio',
  tools: 'Tools',
  apps: 'Apps',
  background: 'Background',
  layers: 'Layers',
}

const SHORTCUTS: [string, string][] = [
  ['⌘ Z / ⇧ ⌘ Z', 'Undo / redo'],
  ['⌘ S', 'Save'],
  ['⌥ ⌘ S', 'Save version'],
  ['⌘ D', 'Duplicate'],
  ['⌘ C / X / V', 'Copy / cut / paste'],
  ['⌘ G / ⇧ ⌘ G', 'Group / ungroup'],
  ['⌘ A', 'Select all'],
  ['⌘ L', 'Lock / unlock'],
  ['⌘ ] / [', 'Bring forward / send backward'],
  ['⇧ ⌘ ] / [', 'Bring to front / send to back'],
  ['Delete', 'Delete'],
  ['Arrows (⇧ ×10)', 'Move'],
  ['+ / −', 'Zoom in and out'],
  ['Space + drag', 'Pan around the design'],
  ['Drag on empty space', 'Select multiple elements'],
  ['Double-click text', 'Edit text'],
  ['Double-click layer name', 'Rename layer'],
  ['V', 'Select tool'],
  ['⇧ R', 'Show or hide rulers'],
  ['Drag from ruler', 'Create guide'],
  ['Esc', 'Clear selection or close'],
  ['⌘ + scroll', 'Zoom at cursor'],
]

export default function Editor({ opened, onClose }: { opened: OpenedDesign; onClose: () => void }) {
  const loadDesign = useEditorStore((s) => s.loadDesign)
  const designId = useEditorStore((s) => s.designId)
  const panel = useEditorStore((s) => s.panel)
  const setPanel = useEditorStore((s) => s.setPanel)
  const dirty = useEditorStore((s) => s.dirty)
  const saving = useEditorStore((s) => s.saving)
  const version = useEditorStore((s) => s.version)
  // v0.31.2 (issue #122): debounce dep — see the autosave effect below
  const savedVersion = useEditorStore((s) => s.savedVersion)
  const isMobile = useIsMobile()
  const [shortcutsOpen, setShortcutsOpen] = useState(false)
  const selectedIds = useEditorStore((s) => s.selectedIds)
  const presentOpen = useEditorStore((s) => s.presentOpen)
  const animateOpen = useEditorStore((s) => s.animateOpen)
  const setAnimateOpen = useEditorStore((s) => s.setAnimateOpen)

  // v0.3.1: image crop dialog (opened from the toolbar or context menu)
  const cropTargetId = useEditorStore((s) => s.cropTargetId)
  const closeCrop = useEditorStore((s) => s.closeCrop)
  const cropPages = useEditorStore((s) => s.pages)
  const cropPageIdx = useEditorStore((s) => s.currentPage)
  const cropElement = cropTargetId
    ? (cropPages[cropPageIdx]?.elements.find((e) => e.id === cropTargetId && e.type === 'image') as ImageElement | undefined)
    : undefined

  // ── load the design ────────────────────────────────────────
  useEffect(() => {
    loadDesign(opened.design)
    if (opened.restored) {
      // The restored work still has to reach storage: the autosave picks it up.
      useEditorStore.setState((s) => ({ dirty: true, version: s.version + 1 }))
      toast({ title: 'Unsaved work restored', description: 'A newer version was still on this device.' })
    } else if (opened.offline) {
      toast({ title: "You're working offline", description: "Changes will be saved as soon as you're back online." })
    }
  }, [opened, loadDesign])

  // ── v0.17 (Wave 2): on-demand webfonts ─────────────────────
  // The catalog is 369 families but only the historic 63 preload with
  // first paint. Scan the open document (and any later mutation —
  // template applies, pastes) so every used family renders correctly.
  useEffect(() => {
    ensureDocumentFonts(cropPages)
  }, [cropPages])

  // ── saving ─────────────────────────────────────────────────
  /** The copy on this device. `dirty` says whether storage already has this work. */
  const saveLocalCopy = useCallback(async () => {
    const st = useEditorStore.getState()
    if (!st.designId) return
    await putDoc({
      designId: st.designId, name: st.designName, width: st.width, height: st.height,
      pages: st.pages, baseUpdatedAt: st.baseUpdatedAt, dirty: st.dirty, savedAt: Date.now(),
    })
  }, [])

  const inFlight = useRef<Promise<boolean> | null>(null)
  const errorReported = useRef(false)
  const [failures, setFailures] = useState(0)

  const save = useCallback((withThumbnail: boolean): Promise<boolean> => {
    if (inFlight.current) return inFlight.current
    const state = useEditorStore.getState()
    const id = state.designId
    if (!id || state.readOnly) return Promise.resolve(false)
    state.markSaving()
    // The version this request carries. Anything that changes meanwhile stays
    // unsaved and goes out with the next round.
    const ackVersion = state.version
    const task = (async () => {
      try {
        // The thumbnail shows the first page; on any other page the previous one is kept.
        const thumbnail = withThumbnail && state.currentPage === 0
          ? (await canvasBridge.captureThumbnail?.()) ?? (await captureThumbnail().catch(() => null))
          : null
        const result = await saveDesign(id, {
          name: state.designName, pages: state.pages, width: state.width, height: state.height,
          baseUpdatedAt: state.baseUpdatedAt, thumbnail,
        })
        const current = useEditorStore.getState()
        if (current.designId !== id) return true
        if (result.pages?.length) {
          // Someone also worked on it elsewhere: adopt the merged result.
          current.applyRemoteOp({
            seq: 0, id: `merge-${Date.now()}`, designId: id, actorId: 'server',
            kind: 'pages:replace', payload: { pages: result.pages }, createdAt: new Date().toISOString(),
          })
          toast({ title: 'Merged with changes from another device' })
        }
        current.setBaseUpdatedAt(result.updatedAt)
        current.markSaved(ackVersion)
        errorReported.current = false
        setFailures(0)
        return true
      } catch (err) {
        console.error('Save failed', err)
        useEditorStore.setState({ saving: false })
        setFailures((n) => n + 1)
        if (!errorReported.current) {
          errorReported.current = true
          toast({
            title: navigator.onLine ? "Couldn't save right now" : 'No connection',
            description: 'Your work is safe on this device. Saving will retry automatically.',
          })
        }
        return false
      } finally {
        inFlight.current = null
        void saveLocalCopy()
      }
    })()
    inFlight.current = task
    return task
  }, [saveLocalCopy])

  // `savedVersion` is a dependency on purpose: if editing continued during a save,
  // this starts the next round once it finishes.
  useEffect(() => {
    if (!dirty || !designId) return
    const t = setTimeout(() => void save(true), failures ? Math.min(60_000, 5_000 * failures) : 1600)
    return () => clearTimeout(t)
  }, [dirty, designId, version, save, savedVersion, failures])

  useEffect(() => {
    if (!dirty || !designId) return
    const t = setTimeout(() => void saveLocalCopy(), 500)
    return () => clearTimeout(t)
  }, [dirty, designId, version, saveLocalCopy])

  useEffect(() => {
    const online = () => { if (useEditorStore.getState().dirty) void save(true) }
    // On a phone, swiping away is often the end: persist right away.
    const hidden = () => {
      if (document.visibilityState !== 'hidden' || !useEditorStore.getState().dirty) return
      void saveLocalCopy()
      void save(false)
    }
    const beforeUnload = (e: BeforeUnloadEvent) => { if (useEditorStore.getState().dirty) e.preventDefault() }
    window.addEventListener('online', online)
    document.addEventListener('visibilitychange', hidden)
    window.addEventListener('beforeunload', beforeUnload)
    return () => {
      window.removeEventListener('online', online)
      document.removeEventListener('visibilitychange', hidden)
      window.removeEventListener('beforeunload', beforeUnload)
      if (useEditorStore.getState().dirty) { void saveLocalCopy(); void save(false) }
    }
  }, [save, saveLocalCopy])

  const close = useCallback(async () => {
    // Finish the running round and, if needed, one more. If that fails, the work
    // stays on this device and the designs overview syncs it later.
    for (let i = 0; i < 2 && useEditorStore.getState().dirty; i += 1) if (!(await save(true))) break
    await saveLocalCopy()
    onClose()
  }, [save, saveLocalCopy, onClose])

  // ── keyboard shortcuts ─────────────────────────────────────
  useEffect(() => {
    const isTyping = () => {
      const el = document.activeElement
      if (!el) return false
      const tag = el.tagName
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (el as HTMLElement).isContentEditable
    }

    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey
      const state = useEditorStore.getState()

      if (e.key === 'Escape') {
        state.clearSelection()
        return
      }
      if (isTyping()) return

      // v0.3.1: Shift+R toggles rulers & guides
      if (!mod && e.shiftKey && e.key.toLowerCase() === 'r') {
        e.preventDefault()
        state.toggleRulers()
        return
      }
      // canva: V switches back to the select tool
      if (!mod && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'v') {
        state.setTool('select')
        return
      }
      // v0.3.1: Ctrl+Alt+S saves a version snapshot
      if (mod && e.altKey && (e.code === 'KeyS' || e.key.toLowerCase() === 's')) {
        e.preventDefault()
        void state.saveVersion()
          .then(() => toast({ title: 'Version saved' }))
          .catch(() => toast({ title: "Couldn't save version", variant: 'destructive' }))
        return
      }

      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        if (e.shiftKey) state.redo()
        else state.undo()
        return
      }
      if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault()
        state.redo()
        return
      }
      if (mod && e.key.toLowerCase() === 's') {
        e.preventDefault()
        // v0.31.2 (issue #122): success only after acknowledgment — the old
        // optimistic toast claimed "saved" even when the in-flight guard
        // skipped the save (or the request later failed)
        void save(true).then((saved) => {
          if (saved) toast({ title: 'Saved' })
        })
        return
      }
      if (mod && e.key.toLowerCase() === 'd') {
        e.preventDefault()
        state.duplicateSelection()
        return
      }
      if (mod && e.key.toLowerCase() === 'c') {
        state.copySelection()
        return
      }
      if (mod && e.key.toLowerCase() === 'x') {
        state.copySelection()
        state.deleteSelection()
        return
      }
      if (mod && e.key.toLowerCase() === 'v') {
        state.pasteClipboard()
        return
      }
      if (mod && e.key.toLowerCase() === 'g') {
        e.preventDefault()
        if (e.shiftKey) state.ungroupSelection()
        else state.groupSelection()
        return
      }
      if (mod && e.key.toLowerCase() === 'a') {
        e.preventDefault()
        const els = state.pages[state.currentPage].elements.filter((el) => !el.locked)
        state.setSelection(els.map((el) => el.id))
        return
      }
      if (mod && e.key.toLowerCase() === 'l') {
        e.preventDefault()
        const hasLocked = state.pages[state.currentPage].elements.some((el) => state.selectedIds.includes(el.id) && el.locked)
        state.setLock(state.selectedIds, !hasLocked)
        return
      }
      if (mod && (e.key === ']' || e.key === '[')) {
        e.preventDefault()
        for (const id of state.selectedIds) state.moveLayer(id, e.key === ']' ? (e.shiftKey ? 'front' : 'up') : (e.shiftKey ? 'back' : 'down'))
        return
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (state.selectedIds.length) {
          e.preventDefault()
          state.deleteSelection()
        }
        return
      }
      // nudge
      if (e.key.startsWith('Arrow') && state.selectedIds.length) {
        e.preventDefault()
        const step = e.shiftKey ? 10 : 1
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0
        const patch = {}
        for (const id of state.selectedIds) {
          const el = state.pages[state.currentPage].elements.find((el) => el.id === id)
          if (el) {
            state.updateElementsLive([id], { x: el.x + dx, y: el.y + dy })
          }
        }
        void patch
        return
      }
      if (e.key === '+' || e.key === '=') state.zoomIn()
      if (e.key === '-') state.zoomOut()
    }

    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [save])

  // ── v0.14 (D2): the paste pipeline ─────────────────────────
  // ONE native handler (the keydown path can't read clipboardData):
  //   1. an OS image file (screenshots, "copy image") → image element
  //      through the uploads-library rail (D1), embed as fallback
  //   2. a Canvix envelope (custom MIME, or the text/plain fallback
  //      Firefox writes) → sanitized elements — cross-tab copy
  //   3. otherwise the internal clipboard (same-tab latency path)
  // Read-only designs never paste; typing surfaces keep their default.
  useEffect(() => {
    const isTyping = () => {
      const el = document.activeElement
      if (!el) return false
      const tag = el.tagName
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (el as HTMLElement).isContentEditable
    }
    const onPaste = (e: ClipboardEvent) => {
      if (isTyping()) return
      const state = useEditorStore.getState()
      if (state.readOnly) return
      const dt = e.clipboardData
      if (!dt) return

      // read EVERYTHING synchronously — the DataTransfer is neutered
      // the moment this handler returns (async continuations see '');
      // for files that means starting the byte read inside the handler
      const img = capturePastedImage(dt)
      const els = readPastedElements(dt)

      // 1. OS image → the media-store library rail (D1)
      if (img) {
        e.preventDefault()
        void (async () => {
          const file = await fileFromClipboard(img)
          const { uploadImageToLibrary, addImageFromFile, addImageFromSrc } = await import('@/components/editor/add-element')
          try {
            const { src, w, h } = await uploadImageToLibrary(file)
            addImageFromSrc(src, w, h)
          } catch {
            // library rail failed (quota/offline) → document embed
            await addImageFromFile(file).catch(() => undefined)
          }
        })()
        return
      }
      // 2. Canvix envelope (cross-tab / cross-window copy)
      if (els.length) {
        e.preventDefault()
        state.pasteElements(els)
        return
      }
      // 3. internal clipboard — the same-tab fast path
      if (state.hasInternalClipboard()) {
        e.preventDefault()
        state.pasteClipboard()
      }
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [])

  // ── drag & drop image files onto the canvas ───────────────
  useEffect(() => {
    const onDragOver = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes('Files')) {
        e.preventDefault()
        e.dataTransfer.dropEffect = 'copy'
      }
    }
    const onDrop = async (e: DragEvent) => {
      const files = e.dataTransfer?.files
      if (!files?.length) return
      e.preventDefault()
      const images = Array.from(files).filter((f) => f.type.startsWith('image/'))
      if (!images.length) return
      const { addImageFromSrc, fillFrameAt, readImageFile, uploadImageToLibrary } = await import('./add-element')
      const stageRect = canvasBridge.stage?.container().getBoundingClientRect()
      let ok = 0
      let filled = 0
      for (const file of images) {
        try {
          // If the upload fails, the image is embedded in the design itself; it
          // moves to the media library on the next save.
          const { src, w, h } = await uploadImageToLibrary(file).catch(() => readImageFile(file))
          const pageX = (e.clientX - (stageRect?.left ?? 0) - canvasBridge.pan.x) / canvasBridge.zoom
          const pageY = (e.clientY - (stageRect?.top ?? 0) - canvasBridge.pan.y) / canvasBridge.zoom
          if (fillFrameAt(pageX, pageY, src, w, h)) filled += 1
          else addImageFromSrc(src, w, h, true)
          ok += 1
        } catch { /* skip unreadable files */ }
      }
      if (filled) toast({ title: `${filled > 1 ? `${filled} frames filled` : 'Frame filled'}` })
      else if (ok) toast({ title: `${ok > 1 ? `${ok} images added` : 'Image added'}` })
    }
    window.addEventListener('dragover', onDragOver)
    window.addEventListener('drop', onDrop)
    return () => {
      window.removeEventListener('dragover', onDragOver)
      window.removeEventListener('drop', onDrop)
    }
  }, [])

  // ── render panel ───────────────────────────────────────────
  const renderPanel = () => {
    switch (panel) {
      case 'templates': return <TemplatesPanel />
      case 'elements': return <ElementsPanel />
      case 'text': return <TextPanel />
      case 'uploads': return <UploadsPanel />
      case 'photos': return <PhotosPanel />
      case 'audio': return <AudioPanel />
      case 'brand': return <BrandPanel />
      case 'tools': return <ToolsPanel />
      case 'apps': return <AppsPanel />
      case 'background': return <BackgroundPanel />
      case 'layers': return <LayersPanel />
      default: return null
    }
  }

  const hasPanel = panel !== null

  return (
    <div className="cv h-dvh w-full flex flex-col pt-[env(safe-area-inset-top)] bg-(--ink-900) overflow-hidden">
      <TopBar onClose={() => void close()} onSave={async () => { await save(true) }} onShortcuts={() => setShortcutsOpen(true)} />

      <div className="flex flex-1 min-h-0">
        {/* desktop rail */}
        <div className="hidden md:flex">
          <LeftRail vertical />
        </div>

        {/* panel — desktop: sidebar; mobile: overlay sheet */}
        {hasPanel && (
          <aside
            className={
              isMobile
                ? 'fixed inset-x-0 bottom-14 top-14 z-40 bg-(--ink-800) flex flex-col'
                : 'w-[320px] bg-(--ink-800) border-r border-white/[0.07] flex flex-col shrink-0'
            }
          >
            {isMobile && (
              <div className="flex items-center justify-between px-4 py-3 border-b border-white/[0.07] shrink-0">
                <h2 className="font-bold text-sm text-white">{PANEL_TITLES[panel]}</h2>
                <Button variant="ghost" size="icon" className="rounded-[2px] text-white hover:bg-white/10 hover:text-white" onClick={() => setPanel(null)} aria-label="Close panel">
                  <X size={16} />
                </Button>
              </div>
            )}
            <div className="flex-1 min-h-0">{renderPanel()}</div>
          </aside>
        )}

        {/* canvas workspace */}
        <main className="flex-1 relative min-w-0 min-h-0" aria-label="Design">
          <CanvasStage />
          <PageBar />
          <ZoomControls />
        </main>

        {/* v0.5: Animate panel — canva-style right side panel */}
        {animateOpen && (
          <aside className={isMobile ? 'fixed inset-x-0 bottom-0 top-14 z-50 bg-(--ink-800) flex flex-col pb-[env(safe-area-inset-bottom)]' : 'w-[300px] bg-(--ink-800) border-l border-white/[0.07] flex flex-col shrink-0'}>
            <AnimatePanel onClose={() => setAnimateOpen(false)} />
          </aside>
        )}
      </div>

      {/* v0.35 (M2): bottom-sheet properties — the contextual toolbar's
          full control set as a wrap-layout sheet (grab handle, element
          title, close), replacing the old one-row horizontal scroll bar.
          Selecting an element on phones shows everything at thumb size. */}
      {isMobile && selectedIds.length > 0 && (
        <MobilePropsSheet>
          <ContextToolbar variant="sheet" />
        </MobilePropsSheet>
      )}

      {/* mobile rail */}
      <div className="md:hidden border-t border-white/[0.07] pb-[env(safe-area-inset-bottom)] bg-(--ink-700)">
        <LeftRail vertical={false} />
      </div>

      {/* save indicator (mobile) */}
      {isMobile && saving && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 text-xs bg-(--accent) text-(--ink-900) px-3 py-1 rounded-[2px]">
          Saving…
        </div>
      )}

      {presentOpen && <EditorPresentation />}

      {/* v0.3.1: image crop dialog */}
      {cropElement && (
        <CropDialog element={cropElement} open onOpenChange={(o) => { if (!o) closeCrop() }} />
      )}

      <Dialog open={shortcutsOpen} onOpenChange={setShortcutsOpen}>
        <DialogContent className="rounded-[2px] bg-(--ink-800) border-white/10 text-white sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg font-bold">
              <Keyboard size={18} className="text-(--text-dim)" /> Keyboard shortcuts
            </DialogTitle>
          </DialogHeader>
          <div className="divide-y divide-white/[0.07]">
            {SHORTCUTS.map(([keys, label]) => (
              <div key={keys} className="flex items-center justify-between py-2">
                <span className="text-[13px] text-white/70">{label}</span>
                <kbd className="text-[11px] font-semibold bg-white/[0.08] border border-white/10 rounded-[2px] px-2 py-1">{keys}</kbd>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}

/** Present from the editor: same screen as the present route, with editable notes. */
function EditorPresentation() {
  const pages = useEditorStore((s) => s.pages)
  const width = useEditorStore((s) => s.width)
  const height = useEditorStore((s) => s.height)
  const name = useEditorStore((s) => s.designName)
  const designId = useEditorStore((s) => s.designId)
  const start = useEditorStore((s) => s.currentPage)
  return (
    <Presentation
      id={designId ?? ''} name={name} pages={pages} width={width} height={height} start={start}
      onClose={() => useEditorStore.getState().setPresentOpen(false)}
      onNoteChange={(page, text) => useEditorStore.getState().setPageNotes(page, text)}
    />
  )
}
