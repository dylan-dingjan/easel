// Uploads to the media library. Replaces Canvix's chunked upload; the actual work
// happens in src/data/media.ts.
import { uploadMedia } from '../../../data/media'

export interface UploadHandle {
  id: string
  size: number
  mime: string
}

const urls = new Map<string, string>()

export async function uploadMediaFile(file: File, onProgress?: (ratio: number) => void): Promise<UploadHandle> {
  const item = await uploadMedia(file, file.name, { onProgress: onProgress })
  urls.set(item.id, item.url)
  return { id: item.id, size: item.size, mime: item.mime }
}

/** Remembers the URL of a media library file so `mediaSrc` can resolve it. */
export function rememberUrl(id: string, url: string): void {
  urls.set(id, url)
}

/** The URL that gets stored in a design. */
export function mediaSrc(id: string): string {
  const url = urls.get(id)
  if (!url) throw new Error('Unknown media file.')
  return url
}
