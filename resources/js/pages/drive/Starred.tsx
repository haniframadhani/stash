/** Starred page (ROUTES_SPEC §3 `drive.starred`, task 4.1; UI_SPEC §9):
 *  every active starred image, full cards; ★ opens the menu to Unstar. Batch
 *  selection (task 2.3) works like My Files; the selection bar can unstar or
 *  trash the whole selection. Loading is handled by Inertia, Empty by
 *  `EmptyState`, Error by the global flash; the list reloads through the
 *  `items.star` redirect. */
import { Head, router } from '@inertiajs/react'
import { Star } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import Layout from '../../components/Layout.js'
import EmptyState from '../../components/drive/EmptyState.js'
import ImageCard, { type SelectModifiers } from '../../components/drive/ImageCard.js'
import ContextMenu from '../../components/drive/ContextMenu.js'
import SelectionBar from '../../components/drive/SelectionBar.js'
import { imageMenuItems } from '../../lib/imageMenu.js'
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
  /** Folders cannot be starred in v1; always empty. */
  folders: { id: number, name: string }[]
  images: ImageItem[]
}

export default function DriveStarred({ folders, images }: Props) {
  const [menu, setMenu] = useState<{ image: ImageItem, x: number, y: number } | null>(null)
  const [selection, setSelection] = useState<SelectionState>(EMPTY_SELECTION)
  const empty = folders.length === 0 && images.length === 0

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
      if (menu !== null) return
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
  }, [sortedIds, menu])

  const selectedImages = images.filter((image) => selection.ids.has(image.id))

  const unstar = (image: ImageItem) => {
    router.post('/items/star', { imageIds: [image.id], folderIds: [], starred: false }, { preserveScroll: true })
  }

  const batchUnstar = () => {
    const ids = [...selection.ids]
    if (ids.length === 0) return
    setSelection(EMPTY_SELECTION)
    router.post('/items/star', { imageIds: ids, folderIds: [], starred: false }, {
      preserveScroll: true,
      onError: () => showToast('error', 'Could not unstar the selection.'),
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
      <Head title="Starred" />
      <div className="flex flex-col gap-4 px-4 py-6 sm:px-6">
        <h1 className="flex items-center gap-3 text-xl font-bold text-g-heading">
          <span aria-hidden className="h-6 w-[3px] shrink-0 rounded-full bg-[image:var(--g-tick)]" />
          Starred
        </h1>
        {empty ? (
          <EmptyState icon={Star} title="No starred images yet" hint="Star images to find them quickly." />
        ) : (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
            {images.map((image) => (
              <ImageCard
                key={image.id}
                image={image}
                selected={selection.ids.has(image.id)}
                onSelect={(modifiers) => selectImage(image.id, modifiers)}
                onToggleSelect={() => toggleImage(image.id)}
                onContextMenu={(x, y) => setMenu({ image, x, y })}
                onOpenMenu={(x, y) => setMenu({ image, x, y })}
              />
            ))}
          </ul>
        )}
      </div>
      <SelectionBar
        count={selection.ids.size}
        onClear={() => setSelection(clearSelection())}
        onStar={batchUnstar}
        starred={selectedImages.length > 0 && selectedImages.every((image) => image.starred)}
        onTrash={batchTrash}
      />
      {menu && (
        <ContextMenu
          label={`Actions for ${menu.image.name}`}
          items={imageMenuItems(menu.image, { onStar: () => { const target = menu.image; setMenu(null); unstar(target) } })}
          x={menu.x}
          y={menu.y}
          onClose={() => setMenu(null)}
        />
      )}
    </Layout>
  )
}
