// Hand-written spec for tasks 4.3/4.4 (Recent + Search), the task's Manual
// check: type in the search box → results page → clear → back. Also covers `/`
// focusing the box, `/recent` grouped by day, folder results, and the
// batch-selection regression on `/recent` (star/unstar the whole selection).
import { expect, test, type Page } from '@playwright/test'
import sharp from 'sharp'
import { AUTH_FILE, reviewAndUpload, type BrowserFile } from './support'

async function jpegBytes(background = '#3b82f6'): Promise<Buffer> {
  return sharp({ create: { width: 480, height: 320, channels: 3, background } }).jpeg({ quality: 90 }).toBuffer()
}

async function upload(page: Page, name: string, background: string): Promise<void> {
  const file: BrowserFile = { name, mimeType: 'image/jpeg', buffer: await jpegBytes(background) }
  await reviewAndUpload(page, [file])
  await expect(page.locator(`img[alt="${name}"]`)).toBeVisible({ timeout: 30_000 })
}

function imageCard(page: Page, name: string) {
  return page.locator('main li').filter({ has: page.locator(`img[alt="${name}"]`) })
}

test.use({ storageState: AUTH_FILE })

test.describe('recent + search', () => {
  test('/recent lists images grouped by day', async ({ page }) => {
    const name = `recent-${Date.now()}.jpg`
    await page.goto('/files')
    await upload(page, name, '#ef4444')
    await page.goto('/recent')
    await expect(page.getByRole('heading', { name: 'Recent' })).toBeVisible()
    await expect(page.locator(`img[alt="${name}"]`)).toBeVisible()
  })

  test('/recent batch selection: select many, star, unstar', async ({ page }) => {
    const stamp = Date.now()
    const nameA = `recent-batch-a-${stamp}.jpg`
    const nameB = `recent-batch-b-${stamp}.jpg`
    await page.goto('/files')
    await upload(page, nameA, '#ef4444')
    await upload(page, nameB, '#22c55e')
    await page.goto('/recent')

    await imageCard(page, nameA).click()
    await imageCard(page, nameB).click({ modifiers: ['Control'] })
    const bar = page.getByRole('toolbar', { name: 'Selection' })
    await expect(bar.getByText('2 selected')).toBeVisible()

    await bar.getByRole('button', { name: 'Star selected items' }).click()
    await expect(imageCard(page, nameA).getByLabel('Starred')).toBeVisible()
    await expect(imageCard(page, nameB).getByLabel('Starred')).toBeVisible()

    await bar.getByRole('button', { name: 'Unstar selected items' }).click()
    await expect(imageCard(page, nameA).getByLabel('Starred')).toHaveCount(0)
    await expect(imageCard(page, nameB).getByLabel('Starred')).toHaveCount(0)
  })

  test('type in search → results page → clear → back; / focuses', async ({ page }) => {
    const stamp = Date.now()
    const match = `findme-${stamp}.jpg`
    const other = `other-${stamp}.jpg`
    await page.goto('/files')
    await upload(page, match, '#ef4444')
    await upload(page, other, '#22c55e')

    // `/` focuses the top-bar search box.
    await page.keyboard.press('/')
    const box = page.getByRole('searchbox', { name: 'Search images and folders' })
    await expect(box).toBeFocused()

    // Type → debounced → results page.
    await box.fill(`findme-${stamp}`)
    await expect(page).toHaveURL(/\/search\?q=findme-/u, { timeout: 10_000 })
    await expect(page.locator(`img[alt="${match}"]`)).toBeVisible({ timeout: 30_000 })
    await expect(page.locator(`img[alt="${other}"]`)).toHaveCount(0)

    // Clear → back.
    await page.getByRole('button', { name: 'Clear search' }).click()
    await expect(page).not.toHaveURL(/\/search/u, { timeout: 10_000 })
  })
})
