/** Top-bar search (UI_SPEC §4/§8, tasks 4.3/4.4). Debounced name search to
 *  `/search?q=`; `/` focuses it (unless typing); a clear button restores the
 *  previous page. Controlled, synced from the URL on navigation. */
import { router, usePage } from '@inertiajs/react'
import { Search, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

const DEBOUNCE_MS = 250

function isTextEntry(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable) return true
  if (target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return true
  if (target instanceof HTMLInputElement) {
    return !['checkbox', 'radio', 'button', 'submit', 'reset', 'range', 'file', 'color'].includes(target.type)
  }
  return false
}

function queryFromUrl(url: string): string {
  try { return new URL(url, 'http://localhost').searchParams.get('q') ?? '' } catch { return '' }
}

export default function SearchBox() {
  const { url } = usePage()
  const urlQ = queryFromUrl(url)
  const onSearchPage = url.split('?')[0] === '/search'
  const [q, setQ] = useState(urlQ)
  const inputRef = useRef<HTMLInputElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  // Stay in sync when navigation changes `q` (or leaves `/search`).
  useEffect(() => { setQ(urlQ) }, [urlQ, url])

  // `/` focuses the search box, unless the user is typing.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== '/') return
      if (isTextEntry(event.target)) return
      event.preventDefault()
      inputRef.current?.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => () => clearTimeout(timer.current), [])

  const goToSearch = (value: string, replace = true) => {
    router.get('/search', { q: value }, { replace, preserveScroll: true, preserveState: true })
  }

  const clearSearch = () => {
    clearTimeout(timer.current)
    setQ('')
    if (onSearchPage) window.history.back()
  }

  const onChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const value = event.target.value
    setQ(value)
    clearTimeout(timer.current)
    if (value.trim() === '') {
      clearSearch()
      return
    }
    timer.current = setTimeout(() => goToSearch(value), DEBOUNCE_MS)
  }

  return (
    <div className="mx-auto hidden w-full max-w-xl items-center gap-2 rounded-g-ctl border border-transparent bg-g-raised px-4 py-2 text-g-muted focus-within:border-g-line-strong focus-within:bg-g-panel sm:flex">
      <Search className="h-4 w-4 shrink-0" aria-hidden />
      <input
        ref={inputRef}
        type="search"
        value={q}
        onChange={onChange}
        placeholder="Search images and folders"
        aria-label="Search images and folders"
        className="w-full bg-transparent text-sm text-g-heading outline-none placeholder:text-g-muted"
        autoComplete="off"
      />
      {q !== '' && (
        <button
          type="button"
          onClick={clearSearch}
          aria-label="Clear search"
          className="rounded-g-ctl p-1 text-g-text-2 transition hover:bg-g-panel hover:text-g-heading"
        >
          <X className="h-4 w-4" aria-hidden />
        </button>
      )}
    </div>
  )
}
