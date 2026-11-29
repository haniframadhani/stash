/** Body contract of `images.update` (ROUTES_SPEC §4): rename (task 2.2) and
 *  `starred` (task 4.1); both optional. Names follow the same rules as
 *  folders: 1–255 chars, no path separators; the sibling-clash rule is
 *  business logic in app/Services/Images.ts.
 */
import { z } from 'zod'

const noSeparators = (value: string) => !value.includes('/') && !value.includes('\\')

const imageName = z
  .string()
  .trim()
  .min(1, 'Image name is required.')
  .max(255)
  .refine(noSeparators, 'Image names cannot contain / or \\.')

export const ImageUpdateSchema = z.object({
  name: imageName.optional(),
  starred: z.boolean().optional(),
})

/** `:id` path segment of `images.update`: digits only, so any other segment is
 *  an unknown image (404), not a validation error (422). */
export const ImageIdParams = z.object({
  id: z.string().regex(/^\d+$/),
})

/** `images.restoreVersion`: the image id and the pinned version to make
 *  current. A version that is unknown or already pruned is a 404. */
export const ImageVersionParams = z.object({
  id: z.string().regex(/^\d+$/),
  version: z.string().regex(/^\d+$/),
})
