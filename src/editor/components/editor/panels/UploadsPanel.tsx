import { touchMedia } from '../../../../data/media'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Upload, Trash2, ImageIcon, Replace, Wallpaper, Music, Film, Loader2, Pencil } from 'lucide-react'
import { replaceSelectedImage, addImageFromSrc, addAudioFromLibrary, addVideoFromLibrary, uploadImageToLibrary, addAudioFromFile, addVideoFromFile, probeImageSize } from '../add-element'
import { createImageElement } from '@/lib/types'
import { mediaSrc } from '@/lib/media/media-client'
import { useEditorStore } from '@/store/editor-store'
import { toast } from '@/hooks/use-toast'
import { cn } from '@/lib/utils'
import { fetchLibrary, renameLibraryItem, removeLibraryItem, formatBytes, type LibraryItem } from '@/lib/media/library-client'

// ── v0.14 (D1): the persistent uploads library ──────────────
// Reads the media library (src/data/media.ts) through the storage adapter.
// Identical content is stored only once. Removing a file only hides it, so
// designs that use it keep working.

interface MediaUpload {
  key: string
  name: string
  kind: 'image' | 'audio' | 'video'
  ratio: number
  failed?: boolean
}

export function UploadsPanel() {
  const fileRef = useRef<HTMLInputElement>(null)
  const [mediaUploads, setMediaUploads] = useState<MediaUpload[]>([])
  const [items, setItems] = useState<LibraryItem[] | null>(null)
  const [usedBytes, setUsedBytes] = useState(0)
  const [renaming, setRenaming] = useState<{ id: string; value: string } | null>(null)
  const selectedIds = useEditorStore((s) => s.selectedIds)
  const pages = useEditorStore((s) => s.pages)
  const currentPage = useEditorStore((s) => s.currentPage)
  const hasImageSelected = pages[currentPage].elements.some(
    (e) => selectedIds.includes(e.id) && e.type === 'image'
  )

  const refresh = useCallback(async () => {
    try {
      const lib = await fetchLibrary()
      setItems(lib.items)
      setUsedBytes(lib.usedBytes)
    } catch {
      // storage error: keep whatever we had; the panel is non-critical
    }
  }, [])

  useEffect(() => {
    // async state updates live in the .then — never synchronously
    // inside the effect body (react-hooks/set-state-in-effect)
    let cancelled = false
    void fetchLibrary()
      .then((lib) => {
        if (cancelled) return
        setItems(lib.items)
        setUsedBytes(lib.usedBytes)
      })
      .catch(() => {
        // storage error: the panel shows its empty state
      })
    return () => {
      cancelled = true
    }
  }, [])

  const handleFiles = async (files: FileList | null) => {
    if (!files?.length) return
    for (const file of Array.from(files)) {
      const kind = file.type.startsWith('image/')
        ? 'image'
        : file.type.startsWith('audio/')
          ? 'audio'
          : file.type.startsWith('video/')
            ? 'video'
            : null
      if (!kind) continue
      const key = `${file.name}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
      setMediaUploads((prev) => [...prev, { key, name: file.name, kind, ratio: 0 }])
      try {
        if (kind === 'image') {
          // v0.14 (D1): images go to the media store (deduped and kept in
          // the library) instead of being embedded in the document
          const { src, w, h } = await uploadImageToLibrary(file, (ratio) => {
            setMediaUploads((prev) => prev.map((u) => (u.key === key ? { ...u, ratio } : u)))
          })
          if (hasImageSelected) {
            replaceSelectedImage(src, w, h)
            toast({ title: 'Photo replaced' })
          } else {
            addImageFromSrc(src, w, h)
            toast({ title: 'Photo added' })
          }
        } else {
          const add = kind === 'audio' ? addAudioFromFile : addVideoFromFile
          await add(file, (ratio) => {
            setMediaUploads((prev) => prev.map((u) => (u.key === key ? { ...u, ratio } : u)))
          })
          toast({ title: kind === 'audio' ? 'Audio added' : 'Video added' })
        }
        setMediaUploads((prev) => prev.filter((u) => u.key !== key))
      } catch (err) {
        setMediaUploads((prev) => prev.map((u) => (u.key === key ? { ...u, failed: true } : u)))
        setTimeout(() => setMediaUploads((prev) => prev.filter((u) => u.key !== key)), 30_000)
        toast({
          title: `Couldn't upload ${file.name}`,
          description: err instanceof Error ? err.message.slice(0, 140) : undefined,
          variant: 'destructive',
        })
      }
    }
    void refresh()
  }

  const insertItem = async (item: LibraryItem) => {
    // Marks the file as used so cleanup keeps it, even before the design is saved.
    void touchMedia(item.id).catch(() => undefined)
    try {
      if (item.mime.startsWith('image/')) {
        const { w, h } = await probeImageSize(mediaSrc(item.id))
        if (hasImageSelected) {
          replaceSelectedImage(mediaSrc(item.id), w, h)
          toast({ title: 'Photo replaced' })
        } else {
          addImageFromSrc(mediaSrc(item.id), w, h)
        }
      } else if (item.mime.startsWith('audio/')) {
        await addAudioFromLibrary(item.id, item.name ?? 'Audio')
      } else if (item.mime.startsWith('video/')) {
        await addVideoFromLibrary(item.id, item.name ?? 'Video')
      }
    } catch {
      toast({ title: "Couldn't add this file", variant: 'destructive' })
    }
  }

  const setAsBackground = async (item: LibraryItem) => {
    const { w, h } = await probeImageSize(mediaSrc(item.id))
    const state = useEditorStore.getState()
    const ratio = Math.max(state.width / w, state.height / h)
    const bw = Math.round(w * ratio)
    const bh = Math.round(h * ratio)
    state.addElement(
      createImageElement(mediaSrc(item.id), w, h, {
        x: Math.round((state.width - bw) / 2),
        y: Math.round((state.height - bh) / 2),
        width: bw,
        height: bh,
      })
    )
    const el = useEditorStore.getState().pages[useEditorStore.getState().currentPage].elements.at(-1)
    if (el) {
      state.moveLayer(el.id, 'back')
      state.setLock([el.id], true)
    }
    toast({ title: 'Set as background' })
  }

  const commitRename = async () => {
    if (!renaming) return
    const { id, value } = renaming
    setRenaming(null)
    const trimmed = value.trim().slice(0, 200)
    if (!trimmed) return
    const prev = items
    setItems((cur) => (cur ?? []).map((i) => (i.id === id ? { ...i, name: trimmed } : i)))
    try {
      await renameLibraryItem(id, trimmed)
    } catch {
      setItems(prev)
      toast({ title: "Couldn't rename the file", variant: 'destructive' })
    }
  }

  const removeItem = async (item: LibraryItem) => {
    const prev = items
    const previousUsed = usedBytes
    setItems((cur) => (cur ?? []).filter((i) => i.id !== item.id))
    try {
      await removeLibraryItem(item.id)
      setUsedBytes(Math.max(0, previousUsed - item.size))
      toast({
        title: 'Removed from your uploads',
        description: 'Designs that use this file keep working.',
      })
    } catch {
      setItems(prev)
      setUsedBytes(previousUsed)
      toast({ title: "Couldn't remove the file", variant: 'destructive' })
    }
  }

  return (
    <div className="flex flex-col h-full bg-(--ink-800) text-(--text)">
      <div className="px-4 pt-4 pb-3 border-b border-white/[0.07] shrink-0">
        <h3 className="font-bold text-sm">Uploads</h3>
        <p className="text-xs text-white/50 mt-0.5">
          {hasImageSelected ? 'Pick a file to replace the selected photo.' : 'Your own photos, audio and video.'}
        </p>
        {hasImageSelected && (
          <div className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-semibold text-(--text-dim) bg-(--accent)/10 border border-(--accent)/25 rounded-[2px] px-2.5 py-1">
            <Replace size={11} /> Replace
          </div>
        )}
      </div>
      <div
        className="flex-1 overflow-y-auto cv-scroll-dark p-4"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault()
          void handleFiles(e.dataTransfer.files)
        }}
      >
        <button
          onClick={() => fileRef.current?.click()}
          className="w-full rounded-[2px] border-2 border-dashed border-white/15 hover:border-(--accent) hover:bg-(--accent)/10 transition-all py-8 flex flex-col items-center gap-2 text-white/50"
          aria-label="Upload files"
        >
          <Upload size={22} />
          <span className="text-sm font-medium text-white/80">Choose files or drag them here</span>
          <span className="text-xs">Photo, SVG, GIF, audio or video</span>
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/*,audio/*,video/*"
          multiple
          className="hidden"
          onChange={(e) => {
            void handleFiles(e.target.files)
            e.target.value = ''
          }}
          aria-label="Choose a file"
        />

        {mediaUploads.length > 0 && (
          <div className="mt-4 flex flex-col gap-2">
            <h4 className="text-xs font-semibold text-white/50">Uploading</h4>
            {mediaUploads.map((u) => (
              <div
                key={u.key}
                className={cn(
                  'rounded-[2px] border px-3 py-2.5 flex items-center gap-2.5',
                  u.failed ? 'border-red-500/40 bg-red-500/10' : 'border-white/10 bg-white/[0.04]',
                )}
              >
                {u.failed ? (
                  <Film size={16} className="text-red-400 shrink-0" />
                ) : (
                  <Loader2 size={16} className="text-(--text-dim) shrink-0 animate-spin" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    {u.kind === 'audio' ? <Music size={11} className="text-white/50 shrink-0" /> : null}
                    <span className="text-xs truncate text-white/80">{u.name}</span>
                    {u.failed ? <span className="text-[10px] font-semibold text-red-400 shrink-0">failed</span> : null}
                  </div>
                  {!u.failed && (
                    <div className="mt-1.5 h-1 rounded-[2px] bg-white/10 overflow-hidden">
                      <div
                        className="h-full rounded-[2px] bg-(--accent) transition-all"
                        style={{ width: `${Math.round(Math.max(0.04, u.ratio) * 100)}%` }}
                      />
                    </div>
                  )}
                </div>
                {!u.failed && <span className="text-[10px] text-white/40 shrink-0 tabular-nums">{Math.round(u.ratio * 100)}%</span>}
              </div>
            ))}
          </div>
        )}

        {items === null ? (
          <div className="mt-6 flex flex-col items-center py-6 text-white/35">
            <Loader2 size={22} className="animate-spin" />
            <p className="text-xs mt-2.5">Loading uploads</p>
          </div>
        ) : items.length > 0 ? (
          <>
            <div className="flex items-center justify-between mt-6 mb-2">
              <h4 className="text-xs font-semibold text-white/50">Your uploads</h4>
              {usedBytes > 0 && (
                <span className="text-[10px] text-white/40 tabular-nums">
                  {formatBytes(usedBytes)}
                </span>
              )}
            </div>
            <div className="grid grid-cols-3 gap-2">
              {items.map((item) => {
                const isImage = item.mime.startsWith('image/')
                const isAudio = item.mime.startsWith('audio/')
                return (
                  <div key={item.id} className="group relative">
                    {renaming?.id === item.id ? (
                      <input
                        autoFocus
                        value={renaming.value}
                        onChange={(e) => setRenaming({ id: item.id, value: e.target.value })}
                        onBlur={() => void commitRename()}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') void commitRename()
                          if (e.key === 'Escape') setRenaming(null)
                        }}
                        className="w-full rounded-[2px] border border-(--accent)/60 bg-(--ink-900) px-2 py-1.5 text-xs text-white outline-none"
                        aria-label="Rename file"
                      />
                    ) : (
                      <button
                        onClick={() => void insertItem(item)}
                        className={cn(
                          'w-full rounded-[2px] overflow-hidden border transition-all aspect-square bg-(--ink-900)',
                          hasImageSelected
                            ? 'border-(--accent)/60 hover:border-(--accent)'
                            : 'border-white/10 hover:border-(--accent)'
                        )}
                        title={item.name ?? undefined}
                        aria-label={hasImageSelected ? `Replace selected photo with ${item.name ?? 'file'}` : `Add ${item.name ?? 'file'}`}
                      >
                        {isImage ? (
                          <img src={mediaSrc(item.id)} alt={item.name ?? 'Upload'} className="w-full h-full object-cover" loading="lazy" />
                        ) : (
                          <span className="w-full h-full flex flex-col items-center justify-center gap-1.5 text-white/45">
                            {isAudio ? <Music size={20} strokeWidth={1.5} /> : <Film size={20} strokeWidth={1.5} />}
                            <span className="text-[9px] px-1 text-center leading-tight break-all line-clamp-2">
                              {(item.name ?? 'file').replace(/\.[^.]+$/, '')}
                            </span>
                          </span>
                        )}
                      </button>
                    )}
                    <div className="absolute top-1 right-1 hidden group-hover:flex [@media(hover:none)]:flex flex-col gap-1">
                      <button
                        onClick={() => setRenaming({ id: item.id, value: item.name ?? '' })}
                        className="h-7 w-7 rounded-[2px] bg-black/60 backdrop-blur text-white/90 items-center justify-center hover:bg-black/80 flex"
                        title="Rename"
                        aria-label={`Rename ${item.name ?? 'file'}`}
                      >
                        <Pencil size={11} />
                      </button>
                      <button
                        onClick={() => void removeItem(item)}
                        className="h-7 w-7 rounded-[2px] bg-black/60 backdrop-blur text-white/90 items-center justify-center hover:bg-red-600/80 flex"
                        title="Remove"
                        aria-label={`Remove ${item.name ?? 'file'}`}
                      >
                        <Trash2 size={11} />
                      </button>
                    </div>
                    {isImage && (
                      <button
                        onClick={() => void setAsBackground(item)}
                        className="absolute bottom-1 left-1 h-7 w-7 rounded-[2px] bg-black/60 backdrop-blur text-white/90 hidden group-hover:flex [@media(hover:none)]:flex items-center justify-center hover:bg-black/80"
                        title="Use as background"
                        aria-label="Use as background"
                      >
                        <Wallpaper size={13} />
                      </button>
                    )}
                  </div>
                )
              })}
            </div>
            <p className="mt-3 text-[11px] text-white/35 leading-relaxed">
              Removing a file only takes it off this list. Designs that use it keep working.
            </p>
          </>
        ) : (
          <div className="mt-6 flex flex-col items-center py-6 text-white/35">
            <ImageIcon size={28} strokeWidth={1.4} />
            <p className="text-xs mt-2.5 text-center leading-relaxed">No uploads yet.</p>
          </div>
        )}
      </div>
    </div>
  )
}
