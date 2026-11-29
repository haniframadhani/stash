/** Search results page (ROUTES_SPEC §3 `drive.search`, tasks 4.3/4.4;
 *  UI_SPEC §9): `q`, matching folders, matching images. Empty "No results for
 *  *{q}*"; a query-less page invites typing. Loading is handled by Inertia,
 *  Error by the global flash. */
import { Head, Link } from '@inertiajs/react'
import { Folder, Search } from 'lucide-react'
import Layout from '../../components/Layout.js'
import EmptyState from '../../components/drive/EmptyState.js'
import ImageCard from '../../components/drive/ImageCard.js'
import type { FolderItem, ImageItem } from '../../types.js'

interface Props {
  q: string
  folders: FolderItem[]
  images: ImageItem[]
}

export default function DriveSearch({ q, folders, images }: Props) {
  const empty = folders.length === 0 && images.length === 0
  return (
    <Layout>
      <Head title={q === '' ? 'Search' : `Search: ${q}`} />
      <div className="flex flex-col gap-4 px-4 py-6 sm:px-6">
        <h1 className="flex items-center gap-3 text-xl font-bold text-g-heading">
          <span aria-hidden className="h-6 w-[3px] shrink-0 rounded-full bg-[image:var(--g-tick)]" />
          Search
          {q !== '' && <span className="truncate text-base font-normal text-g-muted">“{q}”</span>}
        </h1>

        {q === '' ? (
          <EmptyState icon={Search} title="Search images and folders" hint="Type in the search box to find by name." />
        ) : empty ? (
          <EmptyState icon={Search} title={`No results for "${q}"`} hint="Try a different name." />
        ) : (
          <>
            {folders.length > 0 && (
              <section aria-label="Folders">
                <h2 className="mb-2 text-xs font-bold uppercase tracking-wide text-g-muted">Folders</h2>
                <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {folders.map((folder) => (
                    <li key={folder.id} className="rounded-g-card border border-g-line bg-g-panel transition hover:border-g-line-strong hover:bg-g-raised">
                      <Link href={`/files/${folder.id}`} className="flex min-w-0 items-center gap-3 px-3 py-3" title={folder.name}>
                        <Folder className="h-5 w-5 shrink-0 text-g-accent" aria-hidden />
                        <span className="truncate text-sm text-g-heading">{folder.name}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {images.length > 0 && (
              <section aria-label="Images">
                <h2 className="mb-2 text-xs font-bold uppercase tracking-wide text-g-muted">Images</h2>
                <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
                  {images.map((image) => <ImageCard key={image.id} image={image} />)}
                </ul>
              </section>
            )}
          </>
        )}

        {q !== '' && (
          <p className="text-xs text-g-muted">
            <Link href="/files" className="text-g-accent-text underline underline-offset-2 transition hover:no-underline">Back to My Files</Link>
          </p>
        )}
      </div>
    </Layout>
  )
}
