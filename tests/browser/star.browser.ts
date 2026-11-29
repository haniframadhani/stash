// Hand-written spec for task 4.1 (Star and Starred view), the task's Manual
// check: star two images → open Starred → both listed; unstar → gone. Also
// covers the star badge, the ★ context-menu entry and the selection-bar
// action. `guren browser:map` rewrites generated/, never this.
import { expect, test, type Page } from '@playwright/test'
import sharp from 'sharp'
import { AUTH_FILE, reviewAndUpload, type BrowserFile } from './support'

/** Screenshot home when the run is a `browser:record` run. */
const SHOTS = process.env.GUREN_BROWSER_RUN
  ? `.guren/browser/${process.env.GUREN_BROWSER_RUN}/screenshots`
  : undefined

async function jpegBytes(background = '#3b82f6'): Promise<Buffer> {
  return sharp({ create: { width: 480, height: 320, channels: 3, background } }).jpeg({ quality: 90 }).toBuffer()
}

function imageCard(page: Page, name: string) {
  return page.locator('main li').filter({ has: page.locator(`img[alt="${name}"]`) })
}

async function upload(page: Page, name: string, background: string): Promise<void> {
  const file: BrowserFile = { name, mimeType: 'image/jpeg', buffer: await jpegBytes(background) }
  await reviewAndUpload(page, [file])
  await expect(page.locator(`img[alt="${name}"]`)).toBeVisible({ timeout: 30_000 })
}

test.use({ storageState: AUTH_FILE })

test.describe('star', () => {
  test('star two images, open Starred, both listed; unstar, gone', async ({ page }) => {
    const stamp = Date.now()
    const nameA = `star-a-${stamp}.jpg`
    const nameB = `star-b-${stamp}.jpg`
    await page.goto('/files')
    await upload(page, nameA, '#ef4444')
    await upload(page, nameB, '#22c55e')

    // Star A via the context menu (★ in the menu).
    await imageCard(page, nameA).click({ button: 'right' })
    await page.getByRole('menuitem', { name: 'Star', exact: true }).click()
    await expect(imageCard(page, nameA).getByLabel('Starred')).toBeVisible()

    // Star B via the selection bar (★ in the selection bar).
    await imageCard(page, nameB).click()
    await page.getByRole('toolbar', { name: 'Selection' }).getByRole('button', { name: 'Star selected items' }).click()
    await expect(imageCard(page, nameB).getByLabel('Starred')).toBeVisible()
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/starred-badges.png` })

    // Open Starred: both listed.
    await page.goto('/starred')
    await expect(imageCard(page, nameA)).toBeVisible()
    await expect(imageCard(page, nameB)).toBeVisible()
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/starred-page.png` })

    // Unstar A from the Starred page: gone.
    await imageCard(page, nameA).click({ button: 'right' })
    await page.getByRole('menuitem', { name: 'Unstar', exact: true }).click()
    await expect(imageCard(page, nameA)).toHaveCount(0)
    await expect(imageCard(page, nameB)).toBeVisible()
  })

  test('batch selection on Starred: select many, batch unstar, gone', async ({ page }) => {
    const stamp = Date.now()
    const nameA = `batch-a-${stamp}.jpg`
    const nameB = `batch-b-${stamp}.jpg`
    await page.goto('/files')
    await upload(page, nameA, '#ef4444')
    await upload(page, nameB, '#22c55e')

    // Star both on My Files.
    await imageCard(page, nameA).click({ button: 'right' })
    await page.getByRole('menuitem', { name: 'Star', exact: true }).click()
    await expect(imageCard(page, nameA).getByLabel('Starred')).toBeVisible()
    await imageCard(page, nameB).click({ button: 'right' })
    await page.getByRole('menuitem', { name: 'Star', exact: true }).click()
    await expect(imageCard(page, nameB).getByLabel('Starred')).toBeVisible()

    await page.goto('/starred')
    await expect(imageCard(page, nameA)).toBeVisible()
    await expect(imageCard(page, nameB)).toBeVisible()

    // Batch-select both (click + Ctrl/Cmd toggle), bar shows count.
    await imageCard(page, nameA).click()
    await imageCard(page, nameB).click({ modifiers: ['Control'] })
    const bar = page.getByRole('toolbar', { name: 'Selection' })
    await expect(bar.getByText('2 selected')).toBeVisible()

    // Batch unstar: both leave the Starred view.
    await bar.getByRole('button', { name: 'Unstar selected items' }).click()
    await expect(imageCard(page, nameA)).toHaveCount(0)
    await expect(imageCard(page, nameB)).toHaveCount(0)
  })
})
