// Browser checks use public-URL fixtures. No videos or screenshots leave this device.
const { chromium } = require('playwright-core')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const site = process.env.CUTSYNC_ORIGIN || 'http://127.0.0.1:4811'
async function test() {
  const b = await chromium.launch({ headless: true, channel: 'chrome' })
  const p = await b.newPage({ viewport: { width: 390, height: 844 } })
  p.setDefaultTimeout(15000)
  const dlg = p.locator('dialog'),
    click = async (name, where = p) => where.getByRole('button', { name, exact: true }).click()
  const err = []
  const media = 'data:image/png;base64,' + fs.readFileSync('public/styles/ivy.png').toString('base64')
  p.on('pageerror', (e) => err.push(e.message))
  p.on('request', (r) => {
    if (r.postData()?.startsWith('data:video') || r.postData()?.includes('data:video/'))
      err.push('Sent video')
  })
  const pin = 'https://www.pinterest.com/pin/1234567890/'
  const reel = 'https://www.instagram.com/reel/ABC12345/'
  await p.route('**/api/social', (route) => {
    const { url } = route.request().postDataJSON()
    if (url === pin) return route.fulfill({ json: { url, platform: 'Pinterest', image: media } })
    if (url === reel)
      return route.fulfill({
        json: {
          url,
          platform: 'Instagram',
          message: 'No public cover. Add a screenshot or choose a frame.',
        },
      })
    return route.abort()
  })
  async function fits() {
    assert.ok(
      await dlg.evaluate((d) => d.scrollWidth <= d.clientWidth + 1),
      'Dialog should fit the viewport',
    )
  }
  try {
    await p.goto(site, { waitUntil: 'networkidle' })
    await click('Use sample')
    await p.getByRole('button', { name: /^Add a reference\b/ }).click()
    await fits()
    await p.locator('#socialUrl').fill('https://example.org/invalid')
    await click('Load preview')
    await dlg.getByRole('alert').waitFor()
    await p.locator('#socialUrl').fill(pin + '?utm_source=123')
    await click('Load preview')
    await click('Crop')
    const rect = await p.locator('.cropArea').boundingBox()
    await p.mouse.move(rect.x + 20, rect.y + 12)
    await p.mouse.down()
    await p.mouse.move(rect.x + rect.width - 18, rect.y + rect.height - 22, { steps: 10 })
    await p.mouse.up()
    await p.locator('.cropBounds').waitFor()
    await fits()
    await click('Add to plan only')
    await click('View Pinterest Pin 1')
    assert.equal(await dlg.locator('a').getAttribute('href'), pin)
    assert.ok(await dlg.locator('img').evaluate((el) => el.naturalWidth < 508))
    await click('Close')
    console.log('Pin import, source link and cropped plan photo OK')
    // Simulate a user pasting the link copied from a share sheet.
    await p.evaluate((link) => {
      const transfer = new DataTransfer()
      transfer.setData('text/plain', 'Watch this! ' + link + '?igsh=private')
      document.body.dispatchEvent(
        new ClipboardEvent('paste', { clipboardData: transfer, bubbles: true, cancelable: true }),
      )
    }, reel)
    await click('Load preview')
    await dlg.getByText(/No public cover/).waitFor()
    await click('Add link only')
    await click('View Instagram Reel 2')
    assert.equal(await dlg.locator('a').getAttribute('href'), reel)
    await click('Edit reference')
    // Draw a bundled haircut onto a canvas and record a tiny local video.
    await p.locator('dialog input[type=file]').evaluate(async (el) => {
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 508
      const im = new Image()
      im.src = '/styles/crop.png'
      await im.decode()
      const ctx = canvas.getContext('2d')
      const stream = canvas.captureStream(12),
        r = new MediaRecorder(stream, { mimeType: 'video/webm' })
      const chunks = []
      r.ondataavailable = (e) => chunks.push(e.data)
      const finish = new Promise((resolve) => (r.onstop = resolve))
      r.start()
      for (let i = 0; i < 18; i++) {
        ctx.drawImage(im, 0, 0)
        ctx.fillStyle = '#eee'
        ctx.fillRect(i, 0, 5, 5)
        await new Promise((resolve) => setTimeout(resolve, 70))
      }
      r.stop()
      await finish
      stream.getTracks().forEach((t) => t.stop())
      const transfer = new DataTransfer()
      transfer.items.add(new File(chunks, 'reel.webm', { type: 'video/webm' }))
      el.files = transfer.files
      el.dispatchEvent(new Event('change', { bubbles: true }))
    })
    await p.waitForFunction(() => document.querySelector('.frameRange')?.disabled === false)
    await fits()
    await p.locator('.frameRange').press('ArrowRight')
    await click('Step forward')
    await click('Use this frame')
    await dlg.getByText(/Frame at/).waitFor()
    await click('Try on this cut')
    await dlg.waitFor({ state: 'detached' })
    await p.locator('img.after[src^="data:"]').waitFor()
    assert.equal(await p.locator('.refList button').count(), 2)
    await click('Create barber plan')
    await click('View Instagram Reel 2')
    assert.equal(await dlg.locator('a').getAttribute('href'), reel)
    await click('Close')
    await click('Save for the salon')
    await click('Save cut', dlg)
    await dlg.waitFor({ state: 'detached' })
    await p.reload()
    await p.getByRole('button', { name: /^Saved cuts\b/ }).click()
    await click('Open barber plan')
    await click('View Instagram Reel 2')
    await dlg.getByText(/Frame at/).waitFor()
    await click('Remove')
    assert.equal(await p.locator('.refList button').count(), 1)
    await click('Back to preview')
    await p.locator('img.after[src^="data:"]').waitFor()
    assert.equal(await p.locator('.refList button').count(), 1)
    console.log('Reel fallback, local video seek, try-on, save/reopen and removal OK')
    assert.deepEqual(err, [])
  } catch (e) {
    console.log((await p.locator('body').innerText()).slice(-800))
    throw e
  } finally {
    await b.close()
  }
}
test().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
