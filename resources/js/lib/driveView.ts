/** Grid/list view and sort state for the drive list (ROUTES_SPEC §3: `view`,
 *  `sort`, `order`). URL params win for deep links; missing params fall back to
 *  localStorage (task 4.5) so the choice survives refresh and navigation, then
 *  to defaults. The page syncs the address bar with `history.replaceState`, so
 *  toggling never triggers a server round trip. */
import type { ImageItem } from '../types.js'

export type ViewMode = 'grid' | 'list'
export type SortKey = 'name' | 'modified' | 'size'
export type SortOrder = 'asc' | 'desc'

export interface DriveView {
  view: ViewMode
  sort: SortKey
  order: SortOrder
}

export const DEFAULT_DRIVE_VIEW: DriveView = { view: 'grid', sort: 'name', order: 'asc' }

const VIEWS: readonly ViewMode[] = ['grid', 'list']
const SORT_KEYS: readonly SortKey[] = ['name', 'modified', 'size']
const ORDERS: readonly SortOrder[] = ['asc', 'desc']
const STORAGE_KEY = 'stash.driveView'

function pick<T extends string>(allowed: readonly T[], value: unknown): T | null {
  return typeof value === 'string' ? (allowed.find((candidate) => candidate === value) ?? null) : null
}

function readStoredView(): Partial<DriveView> {
  if (typeof localStorage === 'undefined') return {}
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as Record<string, unknown>
    return {
      view: pick(VIEWS, parsed.view) ?? undefined,
      sort: pick(SORT_KEYS, parsed.sort) ?? undefined,
      order: pick(ORDERS, parsed.order) ?? undefined,
    }
  } catch {
    return {}
  }
}

/** Persist the view prefs so they survive refresh and other pages (task 4.5). */
export function writeDriveViewPrefs(view: DriveView): void {
  if (typeof localStorage === 'undefined') return
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(view))
  } catch {
    // Storage can be unavailable (private mode/quota); the URL still holds state.
  }
}

/** Reads view/sort from URL params, falling back to localStorage then defaults.
 *  Unknown values are ignored so a hand-edited URL cannot wedge the page. */
export function readDriveView(pageUrl: string): DriveView {
  let params: URLSearchParams
  try {
    params = new URL(pageUrl, 'http://localhost').searchParams
  } catch {
    params = new URLSearchParams()
  }
  const stored = readStoredView()
  return {
    view: pick(VIEWS, params.get('view')) ?? stored.view ?? DEFAULT_DRIVE_VIEW.view,
    sort: pick(SORT_KEYS, params.get('sort')) ?? stored.sort ?? DEFAULT_DRIVE_VIEW.sort,
    order: pick(ORDERS, params.get('order')) ?? stored.order ?? DEFAULT_DRIVE_VIEW.order,
  }
}

/** The URL for a view state: defaults are omitted, so `/files` stays clean. */
export function driveViewUrl(path: string, view: DriveView): string {
  const params = new URLSearchParams()
  if (view.view !== DEFAULT_DRIVE_VIEW.view) params.set('view', view.view)
  if (view.sort !== DEFAULT_DRIVE_VIEW.sort) params.set('sort', view.sort)
  if (view.order !== DEFAULT_DRIVE_VIEW.order) params.set('order', view.order)
  const query = params.toString()
  return query ? `${path}?${query}` : path
}

function compareBy(a: ImageItem, b: ImageItem, sort: SortKey): number {
  switch (sort) {
    case 'modified':
      return a.updatedAt - b.updatedAt
    case 'size':
      return a.size - b.size
    case 'name':
      return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
  }
}

/** A sorted copy: name (case-insensitive) / modified / size, with the chosen
 *  order and a name-ascending tiebreak so equal sizes keep a stable order. */
export function sortImages(images: ImageItem[], view: DriveView): ImageItem[] {
  const direction = view.order === 'desc' ? -1 : 1
  return [...images].sort((a, b) => {
    const byKey = compareBy(a, b, view.sort)
    if (byKey !== 0) return byKey * direction
    if (view.sort === 'name') return 0
    return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
  })
}
