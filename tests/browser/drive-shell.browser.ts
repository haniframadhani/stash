// Hand-written spec for the drive shell (TASKS 1.2): the flow the generated
// smoke specs only sample. `guren browser:map` rewrites generated/, never this.
import { expect, test, type Page } from '@playwright/test'
import sharp from 'sharp'
import { AUTH_FILE, initialComponent, reviewAndUpload, type BrowserFile } from './support'

async function gotoLanding(page: Page, url: string): Promise<string | undefined> {
  const response = await page.goto(url)
  expect(response?.status()).toBeLessThan(400)
  return initialComponent(page)
}

test.describe('guest', () => {
  test('/ funnels into the drive and then to the sign-in card', async ({ page }) => {
    await page.goto('/')
    await expect(page).toHaveURL(/\/login$/u)
    expect(await initialComponent(page)).toBe('auth/Login')
  })

  test('/dashboard is gone: a guest gets a 404', async ({ page }) => {
    const response = await page.goto('/dashboard')
    expect(response?.status()).toBe(404)
  })
})

test.describe('signed in', () => {
  test.use({ storageState: AUTH_FILE })

  test('the shell renders with sidebar, upload-capable New and the empty state', async ({ page }) => {
    await gotoLanding(page, '/files')

    await expect(page.getByRole('navigation', { name: 'Drive' })).toBeVisible()
    for (const label of ['My Files', 'Recent', 'Starred', 'Trash']) {
      await expect(page.getByRole('navigation', { name: 'Drive' }).getByText(label)).toBeVisible()
    }
    // New opens the picker since task 1.4 (a plain file picker; the review
    // dialog arrives in 1.6).
    await expect(page.getByRole('button', { name: 'New', exact: true })).toBeEnabled()
    // The images prop defers (task 1.5): either the grid lands after the
    // partial reload or, on an empty drive, the empty state appears.
    const gridOrEmpty = page.locator('main img[alt]').first().or(page.getByText('Drop images here or press New'))
    await expect(gridOrEmpty).toBeVisible({ timeout: 15_000 })
    // Uploads persist between runs on the local database, so the empty state is
    // asserted only when the drive really is empty.
    if ((await page.locator('main img[alt]').count()) === 0) {
      await expect(page.getByText('Drop images here or press New')).toBeVisible()
    }
    // The storage meter reads the shared prop either way.
    await expect(page.getByText(/ used · \d+ images?$/u)).toBeVisible()
  })

  test('/dashboard is gone: /files is the only path', async ({ page }) => {
    const response = await page.goto('/dashboard')
    expect(response?.status()).toBe(404)
  })
})

// Sessions are database-backed and the setup project's AUTH_FILE is shared by
// every spec in the run, so logging out here would kill the session under the
// other files' feet. This one signs itself in first.
test.describe('log out', () => {
  test.use({ storageState: { cookies: [], origins: [] } })

  test('logging out returns to the sign-in card and ends the session', async ({ page }) => {
    await page.goto('/login', { waitUntil: 'networkidle' })
    await page.getByLabel('Email').fill('browser@example.test')
    await page.getByLabel('Password').fill(process.env.BROWSER_TEST_PASSWORD ?? '')
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
    await expect(page).toHaveURL(/\/files$/u)

    await page.getByRole('button', { name: 'Log out' }).click()
    await expect(page).toHaveURL(/\/login$/u)
    // The session is really gone: /files bounces a second time.
    await page.goto('/files')
    await expect(page).toHaveURL(/\/login$/u)
  })
})

test.describe('drawer below lg', () => {
  test.use({ storageState: AUTH_FILE, viewport: { width: 360, height: 800 } })

  test('the sidebar becomes a drawer with a working scrim', async ({ page }) => {
    await gotoLanding(page, '/files')

    const menu = page.getByRole('button', { name: 'Open menu' })
    await expect(menu).toBeVisible()

    await menu.click()
    const dialog = page.getByRole('dialog', { name: 'Drive menu' })
    await expect(dialog).toBeVisible()
    await expect(dialog.getByRole('navigation', { name: 'Drive' })).toBeVisible()

    // Navigating from the drawer closes it; the page changes underneath.
    // A client-side visit keeps the first page's SSR payload, so assert the render.
    await dialog.getByText('Trash').click()
    await expect(page).toHaveURL(/\/trash$/u)
    await expect(page.getByRole('heading', { name: 'Trash', exact: true })).toBeVisible()
  })
})

test.describe('sidebar layout (6.6)', () => {
  test.use({ storageState: AUTH_FILE })

  async function uploadImages(page: Page, count: number): Promise<void> {
    const files: BrowserFile[] = []
    for (let i = 0; i < count; i += 1) {
      files.push({
        name: `layout-${Date.now()}-${i}.jpg`,
        mimeType: 'image/jpeg',
        buffer: await sharp({
          create: { width: 640, height: 400, channels: 3, background: { r: (i * 37) % 255, g: 120, b: 200 } },
        })
          .jpeg({ quality: 80 })
          .toBuffer(),
      })
    }
    await reviewAndUpload(page, files)
  }

  test('sidebar stays viewport-height and keeps meter visible', async ({ page }) => {
    test.setTimeout(180_000)
    await page.setViewportSize({ width: 1440, height: 900 })
    await gotoLanding(page, '/files')

    // Ensure the page is taller than the screen by uploading enough images.
    const existing = await page.locator('main img[alt]').count()
    if (existing < 16) {
      await uploadImages(page, 16 - existing)
      await expect(page.locator('main img[alt]').first()).toBeVisible({ timeout: 15_000 })
    }

    const sidebar = page.locator('aside').first()
    await expect(sidebar).toBeVisible()

    const box = await sidebar.boundingBox()
    expect(box).not.toBeNull()
    expect(Math.abs((box?.height ?? 0) - (900 - 64))).toBeLessThanOrEqual(1)
    expect(Math.abs((box?.y ?? 0) - 64)).toBeLessThanOrEqual(1)

    // Make sure page is actually scrollable, then scroll to bottom.
    const canScroll = await page.evaluate(() => document.documentElement.scrollHeight > window.innerHeight + 10)
    expect(canScroll).toBe(true)
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    await page.waitForTimeout(200)
    const boxAfter = await sidebar.boundingBox()
    expect(Math.abs((boxAfter?.y ?? 0) - 64)).toBeLessThanOrEqual(1)
    expect(Math.abs((boxAfter?.height ?? 0) - (900 - 64))).toBeLessThanOrEqual(1)

    // Short page: create an empty folder and open it.
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.getByRole('button', { name: 'New', exact: true }).click()
    await page.getByRole('menuitem', { name: 'New folder' }).click()
    const folderDialog = page.getByRole('dialog', { name: 'New folder' })
    const folderName = `Layout empty ${Date.now()}`
    await folderDialog.getByLabel('Name').fill(folderName)
    await folderDialog.getByRole('button', { name: 'Create', exact: true }).click()
    await expect(page.getByRole('link', { name: folderName }).first()).toBeVisible({ timeout: 15_000 })
    await page.getByRole('link', { name: folderName }).first().click()
    await expect(page).toHaveURL(/\/files\/\d+$/u)
    await expect(page.getByRole('navigation', { name: 'Folder path' }).getByText(folderName)).toBeVisible({ timeout: 15_000 })

    const shortBox = await sidebar.boundingBox()
    expect(Math.abs((shortBox?.height ?? 0) - (900 - 64))).toBeLessThanOrEqual(1)
    // Sidebar reaches bottom of viewport on short page.
    expect(Math.abs(((shortBox?.y ?? 0) + (shortBox?.height ?? 0)) - 900)).toBeLessThanOrEqual(1)

    // At 1440x500 the meter is inside viewport and nav scrolls within sidebar.
    await page.setViewportSize({ width: 1440, height: 500 })
    await page.waitForTimeout(100)
    const meter = page.getByText(/ used · \d+ images?$/u).first()
    await expect(meter).toBeVisible()
    const meterBox = await meter.boundingBox()
    expect(meterBox).not.toBeNull()
    expect((meterBox?.y ?? 0)).toBeGreaterThanOrEqual(0)
    expect(((meterBox?.y ?? 0) + (meterBox?.height ?? 0))).toBeLessThanOrEqual(500 + 1)

    const nav = page.getByRole('navigation', { name: 'Drive' }).first()
    const navOverflow = await nav.evaluate((el) => {
      const style = getComputedStyle(el)
      return { overflowY: style.overflowY, scrollHeight: el.scrollHeight, clientHeight: el.clientHeight }
    })
    expect(navOverflow.overflowY).toBe('auto')
  })

  test('drawer is full viewport height at 360x740', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 })
    await gotoLanding(page, '/files')
    await page.getByRole('button', { name: 'Open menu' }).click()
    const dialog = page.getByRole('dialog', { name: 'Drive menu' })
    await expect(dialog).toBeVisible()
    const box = await dialog.boundingBox()
    expect(box).not.toBeNull()
    expect(Math.abs((box?.height ?? 0) - 740)).toBeLessThanOrEqual(1)
    expect(Math.abs((box?.y ?? 0) - 0)).toBeLessThanOrEqual(1)

    // Storage meter stays visible at the bottom of the mobile drawer.
    const meter = dialog.getByText(/ used · \d+ images?$/u)
    await expect(meter).toBeVisible()
    const meterBox = await meter.boundingBox()
    expect(meterBox).not.toBeNull()
    expect((meterBox?.y ?? 0) + (meterBox?.height ?? 0)).toBeLessThanOrEqual(740 + 1)
  })
})
