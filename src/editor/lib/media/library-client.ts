// The library of your own uploads. A thin adapter from src/data/media.ts to the
// shape the upload panel expects.
import { mediaLibrary, renameMedia, hideMedia } from '../../../data/media'
import { rememberUrl } from './media-client'

export interface LibraryItem {
  id: string
  mime: string
  name: string | null
  size: number
  createdAt: string
}

export async function fetchLibrary(): Promise<{ items: LibraryItem[]; usedBytes: number }> {
  const items = await mediaLibrary()
  for (const i of items) rememberUrl(i.id, i.url)
  return {
    items: items.map((i) => ({
      id: i.id, mime: i.mime, name: i.name, size: i.size, createdAt: new Date(i.createdAt).toISOString(),
    })),
    usedBytes: items.reduce((sum, i) => sum + i.size, 0),
  }
}

export const renameLibraryItem = (id: string, name: string): Promise<void> => renameMedia(id, name)
export const removeLibraryItem = (id: string): Promise<void> => hideMedia(id)

export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} kB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}
