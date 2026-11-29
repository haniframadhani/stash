// Hand-written spec for TASKS 4.5: the sidebar storage meter reflects the
// image_versions totals after an upload lands. `guren browser:map` rewrites
// generated/, never this.
import { expect, test } from '@playwright/test'
import sharp from 'sharp'
import { AUTH_FILE, initialComponent, reviewAndUpload, type BrowserFile } from './support'

async function jpegBytes(): Promise<Buffer> {
  return sharp({ create: { width: 640, height: 400, channels: 3, background: '#16a34a' } })
    .jpeg({ quality: 90 })
    .toBuffer()
}

function parseMeter(text: string): { usedBytesLabel: string, imageCount: number } {
  const match = text.match(/(.+)\s+used\s+·\s+(\d+)\s+images?/)
  if (!match) throw new Error(`Could not parse storage meter: ${text}`)
  return { usedBytesLabel: match[1], imageCount: Number(match[2]) }
}

test.describe('storage meter (task 4.5)', () => {
  test.use({ storageState: AUTH_FILE })

  test('uploading an image grows the meter count', async ({ page }) => {
    await page.goto('/files')
    expect(await initialComponent(page)).toBe('drive/Index')

    const meter = page.locator('aside').getByText(/\d+\s+images?/)
    await expect(meter).toBeVisible()
    const before = parseMeter((await meter.textContent()) ?? '')

    const fileName = `meter-${Date.now()}.jpg`
    const file: BrowserFile = { name: fileName, mimeType: 'image/jpeg', buffer: await jpegBytes() }
    await reviewAndUpload(page, [file])

    await expect(page.locator(`img[alt="${fileName}"]`)).toBeVisible()
    const after = parseMeter((await meter.textContent()) ?? '')
    expect(after.imageCount).toBeGreaterThan(before.imageCount)
  })
})
