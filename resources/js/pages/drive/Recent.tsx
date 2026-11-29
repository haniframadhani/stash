/** Recent page (ROUTES_SPEC §3 `drive.recent`, task 4.3; UI_SPEC §9): last 100
 *  active images, newest first, grouped by day. Batch selection (task 2.3)
 *  works like My Files/Starred; the bar can star or trash the selection.
 *  Loading is handled by Inertia, Empty by `EmptyState`, Error by the global
 *  flash. */
import { Head, router } from '@inertiajs/react'
import { Clock } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import Layout from '../../components/Layout.js'
import EmptyState from '../../components/drive/EmptyState.js'
import ImageCard, { type SelectModifiers } from '../../components/drive/ImageCard.js'
import SelectionBar from '../../components/drive/SelectionBar.js'
import { showToast } from '../../lib/toastStore.js'
import {
  EMPTY_SELECTION,
  applySelection,
  clearSelection,
  selectAll,
  selectionMode,
  toggleSelection,
  type SelectionState,
} from '../../lib/selection.js'
import type { ImageItem } from '../../types.js'

interface Props {
  images: ImageItem[]
}

/** UTC day key (`YYYY-MM-DD`) for grouping; stable between SSR and hydration. */
function dayKey(epochMs: number): string {
  return new Date(epochMs).toISOString().slice(0, 10)
}

function dayLabel(key: string): string {
  return new Date(`${key}T00:00:00Z`).toLocaleDateString(undefined, { dateStyle: 'long', timeZone: 'UTC' })
}

export default function DriveRecent({ images }: Props) {
  const [selection, setSelection] = useState<SelectionState>(EMPTY_SELECTION)
  const groups = useMemo(() => {
    const order: string[] = []
    const byDay = new Map<string, ImageItem[]>()
    for (const image of images) {
      const key = dayKey(image.createdAt)
      if (!byDay.has(key)) { byDay.set(key, []); order.push(key) }
      byDay.get(key)!.push(image)
    }
    // `images` is newest-first, so days already come out newest-day first.
    return order.map((key) => [key, byDay.get(key)!] as const)
  }, [images])

  // Shift ranges follow the rendered order, across day groups.
  const sortedIds = useMemo(() => images.map((image) => image.id), [images])

  const selectImage = useCallback((id: number, modifiers: SelectModifiers) => {
    setSelection((current) => applySelection(current, sortedIds, id, selectionMode(modifiers)))
  }, [sortedIds])

  const toggleImage = useCallback((id: number) => {
    setSelection((current) => toggleSelection(current, id))
  }, [])

  // Same keys as My Files: Esc clears, Ctrl/Cmd+A selects all.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement || target?.isContentEditable) return
      if (event.key === 'Escape') {
        setSelection((current) => (current.ids.size === 0 ? current : clearSelection()))
        return
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'a') {
        if (document.querySelector('[role="dialog"][aria-modal="true"]')) return
        event.preventDefault()
        setSelection(selectAll(sortedIds))
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [sortedIds])

  const selectedImages = images.filter((image) => selection.ids.has(image.id))
  const allStarred = selectedImages.length > 0 && selectedImages.every((image) => image.starred)

  const batchStar = () => {
    const ids = [...selection.ids]
    if (ids.length === 0) return
    router.post('/items/star', { imageIds: ids, folderIds: [], starred: !allStarred }, {
      preserveScroll: true,
      preserveState: true,
      onError: () => showToast('error', 'Could not update the selection.'),
    })
  }

  const batchTrash = () => {
    const ids = [...selection.ids]
    if (ids.length === 0) return
    setSelection(EMPTY_SELECTION)
    router.post('/items/trash', { imageIds: ids, folderIds: [] }, {
      preserveScroll: true,
      onError: () => showToast('error', 'Could not move the selection to trash.'),
    })
  }

  return (
    <Layout>
      <Head title="Recent" />
      <div className="flex flex-col gap-4 px-4 py-6 sm:px-6">
        <h1 className="flex items-center gap-3 text-xl font-bold text-g-heading">
          <span aria-hidden className="h-6 w-[3px] shrink-0 rounded-full bg-[image:var(--g-tick)]" />
          Recent
        </h1>
        {images.length === 0 ? (
          <EmptyState icon={Clock} title="Nothing here yet" hint="The images you upload appear here first, newest day by day." />
        ) : (
          groups.map(([key, items]) => (
            <section key={key} aria-label={dayLabel(key)} className="flex flex-col gap-2">
              <h2 className="text-xs font-bold uppercase tracking-wide text-g-muted" suppressHydrationWarning>{dayLabel(key)}</h2>
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
                {items.map((image) => (
                  <ImageCard
                    key={image.id}
                    image={image}
                    selected={selection.ids.has(image.id)}
                    onSelect={(modifiers) => selectImage(image.id, modifiers)}
                    onToggleSelect={() => toggleImage(image.id)}
                  />
                ))}
              </ul>
            </section>
          ))
        )}
      </div>
      <SelectionBar
        count={selection.ids.size}
        onClear={() => setSelection(clearSelection())}
        onStar={batchStar}
        starred={allStarred}
        onTrash={batchTrash}
      />
    </Layout>
  )
}
