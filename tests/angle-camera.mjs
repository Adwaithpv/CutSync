import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from 'playwright-core'

// A deterministic feed keeps Chrome's simulated camera connected on Windows.
const origin = process.env.CUTSYNC_ORIGIN || 'http://127.0.0.1:4811'
const camera = path.resolve('test-results', 'angle-camera-' + process.pid + '.y4m')
const frame = Buffer.concat([Buffer.from('FRAME\n'), Buffer.alloc((640 * 480 * 3) / 2, 128)])
fs.mkdirSync('test-results', { recursive: true })
fs.writeFileSync(
  camera,
  Buffer.concat([Buffer.from('YUV4MPEG2 W640 H480 F15:1 Ip A1:1 C420jpeg\n'), frame, frame, frame]),
  { flag: 'wx' },
)
let browser
try {
  browser = await chromium.launch({
    channel: 'chrome',
    args: [
      '--disable-background-networking',
      '--use-fake-ui-for-media-stream',
      '--use-fake-device-for-media-stream',
      '--use-file-for-fake-video-capture=' + camera,
    ],
  })
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' })
  page.setDefaultTimeout(15000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.route('**/*', (route) => {
    const req = route.request()
    const url = new URL(req.url())
    if (
      url.origin === origin &&
      !req.headers()['x-sarvam-key'] &&
      (!url.pathname.startsWith('/api/') || ['/api/status', '/api/analyze'].includes(url.pathname))
    )
      return route.continue()
    errors.push('Unexpected request to ' + url.pathname)
    return route.abort()
  })

  const scan = page.getByRole('dialog', { name: 'Scan my hair' })
  const button = (root, name) => root.getByRole('button', { name, exact: true })
  async function openCamera(name) {
    await button(scan, 'Take photo').click()
    const dialog = page.getByRole('dialog', { name, exact: true })
    await dialog.locator('.selfieTarget').waitFor()
    await dialog.locator('video').evaluate((v) => {
      window.cameraTrack = v.srcObject.getVideoTracks()[0]
    })
    assert.equal(await button(dialog, '3-second timer').getAttribute('aria-pressed'), 'true')
    assert.ok(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
    return dialog
  }
  async function stopped(dialog) {
    await dialog.waitFor({ state: 'detached' })
    await page.waitForFunction(() => window.cameraTrack.readyState === 'ended')
  }

  await page.goto(origin)
  await page.getByLabel('Choose portrait').setInputFiles('public/styles/model.png')
  await button(page, 'Scan my hair').click()
  const side = await openCamera('Side view')
  await button(side, 'Flip guide').click()
  assert.equal(await button(side, 'Flip guide').getAttribute('aria-pressed'), 'true')
  await button(side, 'Capture').click()
  await button(side, 'Cancel timer').click()
  await button(side, 'Capture').click()
  await stopped(side)
  await scan.getByAltText('Side view').waitFor()
  const top = await openCamera('Top view')
  assert.equal(await button(top, 'Flip guide').count(), 0)
  await button(top, 'Back').click()
  await stopped(top)
  await scan.getByAltText('Top example').waitFor()

  const upload = await openCamera('Top view')
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    button(upload, 'Upload photo').click(),
  ])
  await chooser.setFiles('public/angles/crown.jpg')
  await stopped(upload)
  await scan.getByAltText('Top view').waitFor()
  await button(scan, 'Analyse hair').waitFor()
  await button(scan, 'Close').click()
  assert.deepEqual(errors, [])
  console.log('Side and top guides, timer, capture, Back, camera upload and stream cleanup OK')
} finally {
  await browser?.close()
  fs.unlinkSync(camera)
}
