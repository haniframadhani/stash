/** Query contract of `drive.search` (ROUTES_SPEC §3): `q`, a name-contains
 *  needle. Missing/empty `q` is allowed and simply returns no results. */
import { z } from 'zod'

export const SearchQuerySchema = z.object({
  q: z.string().trim().max(255).optional().default(''),
})
