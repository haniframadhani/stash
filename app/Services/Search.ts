/** Name search (ROUTES_SPEC §3 `drive.search`, tasks 4.3/4.4): case-insensitive
 *  "name contains" over active images and folders. A `q` of empty string
 *  matches nothing. Results are capped at `SEARCH_LIMIT`. SQLite LIKE is
 *  case-insensitive for ASCII. */
import { Folder, type FolderRecord } from '../Models/Folder.js'
import { Image, type ImageRecord } from '../Models/Image.js'

export const SEARCH_LIMIT = 200

export interface SearchHits {
  folders: FolderRecord[]
  images: ImageRecord[]
}

/** `q` trimmed; empty → no query. */
export function normalizeQuery(q: string | undefined): string {
  return (q ?? '').trim()
}

export async function searchNames(q: string): Promise<SearchHits> {
  const query = normalizeQuery(q)
  if (query === '') return { folders: [], images: [] }
  const pattern = `%${query}%`

  const [folders, images] = await Promise.all([
    Folder.whereNull('deletedAt').where('name', 'like', pattern).orderBy('name', 'asc').limit(SEARCH_LIMIT).get(),
    Image.whereNull('deletedAt').where('name', 'like', pattern).orderBy('name', 'asc').limit(SEARCH_LIMIT).get(),
  ])
  return { folders, images }
}
