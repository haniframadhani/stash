/** Tasks 4.3/4.4 `/recent` + `/search`. `drive.recent`: last 100 active,
 *  newest first. `drive.search`: name-contains, case-insensitive, active
 *  folders + images, limit 200, `{ q, folders, images }`. */
import { beforeAll, beforeEach, describe, expect, it } from 'bun:test'
import { TestApp } from '@guren/testing'
import app from '../src/app.js'
import { resetDatabase } from '../config/database.js'
import { Folder } from '../app/Models/Folder.js'
import { Image, type ImageRecord } from '../app/Models/Image.js'
import { ImageVersion } from '../app/Models/ImageVersion.js'
import { User } from '../app/Models/User.js'
import { newPublicId } from '../app/Services/ImageStore.js'
import { searchNames } from '../app/Services/Search.js'
import { toSlug } from '../app/Services/Slug.js'

let http: TestApp

beforeAll(async () => { http = await TestApp.fromApp(app) })
beforeEach(async () => { await resetDatabase() })

async function seedImage(name: string, folderId: number | null = null, createdAt?: string): Promise<ImageRecord> {
  const publicId = newPublicId()
  const image = await Image.create({ name, slug: toSlug(name), folderId, currentVersion: 1 }, { set: { publicId } })
  if (createdAt) await Image.update({ id: image.id }, {}, { set: { createdAt } })
  await ImageVersion.create(
    {
      format: 'webp', mime: 'image/webp', ext: 'webp', size: 4, width: 2, height: 2, sha256: `sha-${publicId}`,
      storageKey: `images/${publicId}/v1.webp`, thumbKey: `images/${publicId}/v1.thumb.webp`,
      originalName: `${toSlug(name)}.jpg`, originalFormat: 'jpeg', originalSize: 8, convertOptions: '{}',
    },
    { set: { imageId: image.id, version: 1 } },
  )
  return image
}

async function authClient(): Promise<TestApp> {
  const owner = await User.create({ name: 'Owner', email: 'owner@example.com', password: 'correct-horse-battery' })
  return http.actingAs(owner)
}

describe('searchNames (service)', () => {
  it('matches name-contains, case-insensitive, active only', async () => {
    await seedImage('Sunset Beach')
    await seedImage('beach party')
    await seedImage('mountain')
    await Folder.create({ name: 'Beachfront' })
    await Folder.create({ name: 'Trips' })
    const trashed = await Folder.create({ name: 'beach trashed', parentId: null })
    await Folder.update({ id: trashed.id }, {}, { set: { deletedAt: Date.now() } })

    const hits = await searchNames('BEACH')
    expect(hits.images.map((i) => i.name).sort()).toEqual(['Sunset Beach', 'beach party'])
    expect(hits.folders.map((f) => f.name)).toEqual(['Beachfront'])
  })

  it('empty query returns nothing', async () => {
    await seedImage('x')
    expect(await searchNames('   ')).toEqual({ folders: [], images: [] })
  })
})

describe('drive.search', () => {
  it('sends a guest to login', async () => {
    await http.get('/search?q=x').assertRedirect('/login')
  })

  it('returns q, folders, images; case-insensitive; empty q no results', async () => {
    const client = await authClient()
    await seedImage('Sunset Beach')
    await Folder.create({ name: 'Beachfront' })

    const hit = await (await client.json().get('/search?q=beach')).json<{ props: { q: string, folders: Array<{ name: string }>, images: Array<{ name: string }> } }>()
    expect(hit.props.q).toBe('beach')
    expect(hit.props.folders.map((f) => f.name)).toEqual(['Beachfront'])
    expect(hit.props.images.map((i) => i.name)).toEqual(['Sunset Beach'])

    const empty = await (await client.json().get('/search')).json<{ props: { q: string, folders: unknown[], images: unknown[] } }>()
    expect(empty.props.q).toBe('')
    expect(empty.props.folders).toEqual([])
    expect(empty.props.images).toEqual([])
  })

  it('limits results to 200', async () => {
    const client = await authClient()
    for (let n = 0; n < 205; n++) await seedImage(`match ${n}`)
    const res = await (await client.json().get('/search?q=match')).json<{ props: { images: unknown[] } }>()
    expect(res.props.images).toHaveLength(200)
  })
})

describe('drive.recent', () => {
  it('sends a guest to login', async () => { await http.get('/recent').assertRedirect('/login') })

  it('lists active images newest first, full cards, excludes trashed', async () => {
    const client = await authClient()
    const a = await seedImage('A', null, '2026-11-01T00:00:00.000Z')
    const b = await seedImage('B', null, '2026-11-02T00:00:00.000Z')
    const trashed = await seedImage('Gone', null, '2026-11-03T00:00:00.000Z')
    await Image.update({ id: trashed.id }, {}, { set: { deletedAt: Date.now() } })

    const res = await (await client.json().get('/recent')).json<{ props: { images: Array<{ id: number, name: string, createdAt: number, starred: boolean, urls: { thumb: string } }> } }>()
    expect(res.props.images.map((i) => i.id)).toEqual([b.id, a.id])
    expect(res.props.images[0]?.urls.thumb).toBeTruthy()
  })

  it('caps at 100, newest first', async () => {
    const client = await authClient()
    for (let n = 0; n < 105; n++) await seedImage(`img ${n}`, null, new Date(Date.UTC(2026, 0, 1, 0, n)).toISOString())
    const res = await (await client.json().get('/recent')).json<{ props: { images: Array<{ name: string }> } }>()
    expect(res.props.images).toHaveLength(100)
    expect(res.props.images[0]?.name).toBe('img 104')
  })
})
