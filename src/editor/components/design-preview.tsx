import { lazyComponent } from '@/lib/lazyComponent'
import type { PageData } from '@/lib/types'

const PreviewStage = lazyComponent(() => import('@/components/editor/canvas/preview-stage'))

/** Static render of a single page. The parent sets the size. */
export function DesignPreview({ page, width, height }: { page: PageData; width: number; height: number }) {
  return <PreviewStage page={page} designWidth={width} designHeight={height} animated={false} />
}
