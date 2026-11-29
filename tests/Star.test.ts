/** Task 4.1 Star: `items.star` + `setStarred`, `PATCH images/:id starred`,
 *  and `/starred`. Star is DB-only — no version bump, no object move,
 *  `updated_at` untouched; unknown/trashed ids reject the whole batch. */
import { beforeAll, beforeEach, describe, expect, it } from 'bun:test'
import { TestApp } from '@guren/testing'
import app from '../src/app.js'
import { resetDatabase } from '../config/database.js'
import { Folder } from '../app/Models/Folder.js'
import { Image, type ImageRecord } from '../app/Models/Image.js'
import { ImageVersion } from '../app/Models/ImageVersion.js'
import { User } from '../app/Models/User.js'
import { newPublicId } from '../app/Services/ImageStore.js'
import { setStarred } from '../app/Services/Images.js'
import { toSlug } from '../app/Services/Slug.js'

let http: TestApp

beforeAll(async () => {
  http = await TestApp.fromApp(app)
})

beforeEach(async () => {
  await resetDatabase()
})

/** An active image with a current version row, as an upload would leave it. */
async function seedImage(name: string, folderId: number | null = null, starred = 0): Promise<ImageRecord> {
  const publicId = newPublicId()
  const image = await Image.create(
    { name, slug: toSlug(name), folderId, currentVersion: 1, starred },
    { set: { publicId } },
  )
  await ImageVersion.create(
    {
      format: 'webp',
      mime: 'image/webp',
      ext: 'webp',
      size: 4,
      width: 2,
      height: 2,
      sha256: `sha-${publicId}`,
      storageKey: `images/${publicId}/v1.webp`,
      thumbKey: `images/${publicId}/v1.thumb.webp`,
      originalName: `${toSlug(name)}.jpg`,
      originalFormat: 'jpeg',
      originalSize: 8,
      convertOptions: '{}',
    },
    { set: { imageId: image.id, version: 1 } },
  )
  return image
}

async function authClient(): Promise<TestApp> {
  const owner = await User.create({ name: 'Owner', email: 'owner@example.com', password: 'correct-horse-battery' })
  return http.actingAs(owner).withCsrf()
}

describe('setStarred (service)', () => {
  it('stars and unstars images, reporting only rows that changed', async () => {
    const a = await seedImage('A')
    const b = await seedImage('B')
    expect(await setStarred([a.id, b.id], true)).toBe(2)
    expect((await Image.find(a.id))?.starred).toBe(1)
    // Already starred: a no-op.
    expect(await setStarred([a.id], true)).toBe(0)
    expect(await setStarred([a.id, b.id], false)).toBe(2)
    expect((await Image.find(a.id))?.starred).toBe(0)
  })

  it('is DB-only: no version bump, no updated_at change', async () => {
    const image = await seedImage('Sunset')
    const before = await Image.findOrFail(image.id)
    await setStarred([image.id], true)
    const after = await Image.findOrFail(image.id)
    expect(after.currentVersion).toBe(before.currentVersion)
    expect(after.updatedAt).toBe(before.updatedAt)
    expect(after.name).toBe(before.name)
  })

  it('rejects an empty selection', async () => {
    await expect(setStarred([], true)).rejects.toThrow()
  })

  it('rejects unknown or trashed ids without starring anything', async () => {
    const live = await seedImage('Live')
    const trashed = await seedImage('Gone')
    await Image.update({ id: trashed.id }, {}, { set: { deletedAt: Date.now() } })

    await expect(setStarred([live.id, trashed.id], true)).rejects.toThrow()
    expect((await Image.find(live.id))?.starred).toBe(0)
    await expect(setStarred([live.id, 999999], true)).rejects.toThrow()
    expect((await Image.find(live.id))?.starred).toBe(0)
  })
})

describe('items.star (route)', () => {
  it('rejects a guest', async () => {
    await http.post('/items/star', { imageIds: [1], folderIds: [], starred: true }).assertForbidden()
  })

  it('stars and unstars a batch and redirects back', async () => {
    const client = await authClient()
    const a = await seedImage('A')
    const b = await seedImage('B')

    await client.post('/items/star', { imageIds: [a.id, b.id], folderIds: [], starred: true })
      .assertRedirect()
    expect((await Image.find(a.id))?.starred).toBe(1)
    expect((await Image.find(b.id))?.starred).toBe(1)

    await client.post('/items/star', { imageIds: [a.id], folderIds: [], starred: false }).assertRedirect()
    expect((await Image.find(a.id))?.starred).toBe(0)
    expect((await Image.find(b.id))?.starred).toBe(1)
  })

  it('returns to the page it came from (Referer), staying on /starred', async () => {
    const client = await authClient()
    const image = await seedImage('A', null, 1)
    const response = await client
      .withHeader('Referer', 'http://localhost/starred')
      .post('/items/star', { imageIds: [image.id], folderIds: [], starred: false })
    await response.assertRedirect('http://localhost/starred')
  })

  it('ignores folder ids: only images can be starred', async () => {
    const client = await authClient()
    const folder = await Folder.create({ name: 'Trips' })
    // folderIds alone is not enough...
    await client.post('/items/star', { imageIds: [], folderIds: [folder.id], starred: true }).assertUnprocessable()
    // ...and a folder id alongside an image id is accepted but changes nothing for the folder.
    const image = await seedImage('A', folder.id)
    await client.post('/items/star', { imageIds: [image.id], folderIds: [folder.id], starred: true }).assertRedirect()
    expect((await Image.find(image.id))?.starred).toBe(1)
  })

  it('rejects an empty batch, an unknown image and a trashed image', async () => {
    const client = await authClient()
    await client.post('/items/star', { imageIds: [], folderIds: [], starred: true }).assertUnprocessable()
    await client.post('/items/star', { imageIds: [999999], folderIds: [], starred: true }).assertUnprocessable()

    const image = await seedImage('A')
    await Image.update({ id: image.id }, {}, { set: { deletedAt: Date.now() } })
    await client.post('/items/star', { imageIds: [image.id], folderIds: [], starred: true }).assertUnprocessable()
    expect((await Image.find(image.id))?.starred).toBe(0)
  })

  it('requires `starred`', async () => {
    const client = await authClient()
    const image = await seedImage('A')
    await client.post('/items/star', { imageIds: [image.id], folderIds: [] }).assertUnprocessable()
  })
})

describe('images.update starred', () => {
  it('toggles starred on a single image', async () => {
    const client = await authClient()
    const image = await seedImage('A')

    await client.patch(`/images/${image.id}`, { starred: true }).assertRedirect()
    expect((await Image.find(image.id))?.starred).toBe(1)

    await client.patch(`/images/${image.id}`, { starred: false }).assertRedirect()
    expect((await Image.find(image.id))?.starred).toBe(0)
  })

  it('rejects a guest and a trashed image', async () => {
    const image = await seedImage('A')
    await http.patch(`/images/${image.id}`, { starred: true }).assertForbidden()

    const client = await authClient()
    await Image.update({ id: image.id }, {}, { set: { deletedAt: Date.now() } })
    await client.patch(`/images/${image.id}`, { starred: true }).assertNotFound()
  })
})

describe('/starred page', () => {
  it('lists active starred images with full cards, excluding unstarred and trashed', async () => {
    const owner = await User.create({ name: 'Owner', email: 'owner@example.com', password: 'correct-horse-battery' })
    const starred = await seedImage('Keep', null, 1)
    await seedImage('Skip', null, 0)
    const trashed = await seedImage('Gone', null, 1)
    await Image.update({ id: trashed.id }, {}, { set: { deletedAt: Date.now() } })

    await http.json().actingAs(owner).get('/starred').assertInertia('drive/Starred')
    const response = await http.json().actingAs(owner).get('/starred')
    const page = await response.json<{ props: { folders: unknown[], images: Array<{ id: number, name: string, starred: boolean, urls: { thumb: string } }> } }>()
    expect(page.props.folders).toEqual([])
    expect(page.props.images.map((i) => i.id)).toEqual([starred.id])
    expect(page.props.images[0]?.starred).toBe(true)
    expect(page.props.images[0]?.name).toBe('Keep')
    expect(page.props.images[0]?.urls.thumb).toBeTruthy()
  })

  it('renders empty when nothing is starred', async () => {
    const owner = await User.create({ name: 'Owner', email: 'owner@example.com', password: 'correct-horse-battery' })
    await http.json().actingAs(owner).get('/starred').assertInertia('drive/Starred', { folders: [], images: [] })
  })

  it('sends a guest to login', async () => {
    await http.get('/starred').assertRedirect('/login')
  })
})
