/** Body contract of `items.move` (ROUTES_SPEC §4). `targetFolderId` is
 *  required: `null` is the root, a positive id a folder. The business rules
 *  (cycles, name clashes, unknown items) live in app/Services/Move.ts; here we
 *  only cap the batch and make sure it names something. Arrays may arrive as
 *  JSON or as string fields through a form, hence the per-item coercion.
 */
import { z } from 'zod'

const itemIds = z.array(z.coerce.number().int().positive()).default([])

export const ItemMoveSchema = z
  .object({
    imageIds: itemIds,
    folderIds: itemIds,
    targetFolderId: z.preprocess(
      (value) => (value === '' ? null : value),
      z.coerce.number().int().positive().nullable(),
    ),
  })
  .superRefine((body, ctx) => {
    const total = body.imageIds.length + body.folderIds.length
    if (total === 0) {
      ctx.addIssue({ code: 'custom', path: ['items'], message: 'Select at least one item to move.' })
    }
    if (total > 500) {
      ctx.addIssue({ code: 'custom', path: ['items'], message: 'Move at most 500 items at a time.' })
    }
  })

/** Body contract of `items.trash`, `items.restore` and `items.delete`
 *  (ROUTES_SPEC §4): the same `{ imageIds, folderIds }` batch with no target.
 *  The state rules (must be trashed, must be active) live in
 *  app/Services/Trash.ts. */
export const ItemBatchSchema = z
  .object({ imageIds: itemIds, folderIds: itemIds })
  .superRefine((body, ctx) => {
    const total = body.imageIds.length + body.folderIds.length
    if (total === 0) {
      ctx.addIssue({ code: 'custom', path: ['items'], message: 'Select at least one item.' })
    }
    if (total > 500) {
      ctx.addIssue({ code: 'custom', path: ['items'], message: 'Handle at most 500 items at a time.' })
    }
  })

/** Body contract of `items.star` (ROUTES_SPEC §4, task 4.1): the batch shape
 *  plus `starred`. Only images can be starred, so `folderIds` is accepted for
 *  parity but ignored; at least one image is required. */
export const ItemStarSchema = z
  .object({ imageIds: itemIds, folderIds: itemIds, starred: z.boolean() })
  .superRefine((body, ctx) => {
    if (body.imageIds.length === 0) {
      ctx.addIssue({ code: 'custom', path: ['imageIds'], message: 'Select at least one image to star.' })
    }
    if (body.imageIds.length + body.folderIds.length > 500) {
      ctx.addIssue({ code: 'custom', path: ['items'], message: 'Handle at most 500 items at a time.' })
    }
  })
