/** Image mutations that never touch stored bytes (ROUTES_SPEC §4): renaming
 *  updates `name` and the cosmetic `slug` but not `current_version`, and
 *  starring flips a flag; neither changes a stored object or an immutable
 *  `(publicId, version)` link (PLANNING.md §7, task 4.1).
 */
import { ValidationException } from '@guren/core'
import { Image, type ImageRecord } from '../Models/Image.js'
import { toSlug } from './Slug.js'

export async function renameImage(image: ImageRecord, name: string): Promise<ImageRecord> {
  const siblings = await Image.where({ folderId: image.folderId }).whereNull('deletedAt').get()
  if (siblings.some((sibling) => sibling.id !== image.id && sibling.name.toLowerCase() === name.toLowerCase())) {
    throw ValidationException.withMessages({ name: ['An image with this name already exists.'] })
  }
  if (name === image.name) return image

  // `name` and `slug` are request data (fillable); `updatedAt` is server-chosen.
  await Image.update({ id: image.id }, { name, slug: toSlug(name) }, { set: { updatedAt: new Date().toISOString() } })
  const refreshed = await Image.find(image.id)
  if (!refreshed) throw new Error(`Image ${image.id} disappeared during rename`)
  return refreshed
}

/** Star is DB-only (PLANNING D1): no version bump, no object move and no
 *  `updated_at` change, so sorting by modified is not disturbed. Unknown or
 *  trashed ids reject the whole call (as a move does); an image already in the
 *  requested state is a no-op. Returns how many rows actually changed. */
export async function setStarred(imageIds: readonly number[], starred: boolean): Promise<number> {
  const ids = [...new Set(imageIds)]
  if (ids.length === 0) {
    throw ValidationException.withMessages({ imageIds: ['Select at least one image to star.'] })
  }
  const images = await Image.whereIn('id', ids).whereNull('deletedAt').get()
  if (images.length !== ids.length) {
    throw ValidationException.withMessages({ items: ['Some of the selected items no longer exist.'] })
  }
  const target = starred ? 1 : 0
  const changing = images.filter((image) => image.starred !== target).map((image) => image.id)
  if (changing.length === 0) return 0
  await Image.whereIn('id', changing).update({ starred: target })
  return changing.length
}
