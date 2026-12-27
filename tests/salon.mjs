import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--disable-background-networking', '--enable-unsafe-swiftshader'],
})
const origin = 'http://127.0.0.1:4811/'
const errors = []
async function openShop(fakeLoss = false, viewport = { width: 1200, height: 820 }) {
  const p = await browser.newPage({ serviceWorkers: 'block', viewport })
  const rigs = new Set()
  p.on('response', (response) => {
    const path = new URL(response.url()).pathname
    if (path.endsWith('.glb') && response.ok()) rigs.add(path)
  })
  await p.route('**/*', (r) => (r.request().url().startsWith(origin) ? r.continue() : r.abort()))
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (fakeLoss && m.text() === 'THREE.WebGLRenderer: Error creating WebGL context.') return
    if (/WebGL.*(?:ERROR|INVALID|INCOMPLETE)|shader error/i.test(m.text())) errors.push(m.text())
  })
  if (fakeLoss)
    await p.addInitScript(() => {
      const context = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (type, ...args) {
        return type.startsWith('webgl') ? null : context.call(this, type, ...args)
      }
    })
  await p.goto(origin)
  await p.locator('.shopPhoto[data-renderer="' + (fakeLoss ? 'fallback' : 'live') + '"]').waitFor()
  assert.deepEqual(
    [...rigs].sort(),
    fakeLoss ? [] : ['/salon/cast/customer.glb', '/salon/cast/monty.glb'],
    'Load both character rigs only when WebGL is available',
  )
  return p
}
try {
  const page = await openShop()
  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  const shop = page.locator('.shopScene')
  const panel = page.getByRole('region', { name: 'Haircut window' })
  const grip = page.getByRole('button', { name: 'Move haircut window' })
  const bounds = await shop.boundingBox()
  assert.deepEqual(bounds, { x: 0, y: 0, width: 1200, height: 820 }, 'The shop must fill the viewport')
  const deck = page.locator('audio')
  const status = () => deck.evaluate((el) => [el.paused, el.volume, el.loop])
  const frame = () => page.screenshot({ clip: { x: 135, y: 260, width: 380, height: 365 } })
  const first = await frame()
  await page.waitForTimeout(480)
  assert.ok(!first.equals(await frame()), 'The animated foreground should move')
  await click('Pause salon motion')
  await page.waitForFunction(() => document.documentElement.dataset.motion === 'paused')
  // Flush the last in-flight GPU frame before comparing the two stills.
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  )
  await frame()
  const still = await frame()
  await page.waitForTimeout(270)
  assert.ok(still.equals(await frame()), 'Pause must stop the foreground')
  await click('Close-up salon view')
  assert.equal(await shop.getAttribute('data-close'), 'true')
  assert.ok(!still.equals(await frame()), 'Changing the lens should move the camera even when paused')
  await click('Wide salon view')
  const start = await panel.boundingBox()
  assert.ok(start.x > bounds.width * 0.5 && start.x + start.width < bounds.width)
  const handle = await grip.boundingBox()
  const gx = handle.x + handle.width / 2,
    gy = handle.y + 12
  await page.mouse.move(gx, gy)
  await page.mouse.down()
  await page.mouse.move(gx - 300, gy + 48, { steps: 5 })
  await page.mouse.up()
  const moved = await panel.boundingBox()
  assert.ok(Math.abs(moved.x - start.x + 300) < 2 && Math.abs(moved.y - start.y - 48) < 2)
  await grip.press('Home')
  assert.ok(Math.abs((await panel.boundingBox()).x - start.x) < 2)
  await click('Enlarge haircut window')
  assert.ok((await panel.boundingBox()).width > start.width)
  await page.keyboard.press('Escape')
  await grip.waitFor()
  await click('Minimize haircut window')
  assert.ok(await panel.isHidden())
  await click('Restore haircut window')
  assert.ok(await panel.isVisible())
  await click('Switch TV channel')
  assert.match(
    await page.getByRole('button', { name: 'Switch TV channel' }).getAttribute('title'),
    /Test card/,
  )
  await click('Play salon motion')
  assert.ok((await status())[0])
  await click('Turn on salon radio')
  await page.waitForFunction(() => document.querySelector('audio').currentTime > 0)
  assert.deepEqual(await status(), [false, 0.32, true])
  await page.getByRole('slider', { name: 'Salon radio volume' }).press('ArrowRight')
  assert.equal((await status())[1], 0.33)
  await click('Use sample')
  await page.getByRole('button', { name: 'Find my style' }).waitFor()
  await page.locator('.screenScroll').evaluate((el) => {
    el.scrollTop = 96
  })
  const offset = await page.locator('.screenScroll').evaluate((el) => el.scrollTop)
  await click('Minimize haircut window')
  await click('Restore haircut window')
  assert.equal(await page.locator('.screenScroll').evaluate((el) => el.scrollTop), offset)
  assert.equal((await status())[0], false)
  await click('Turn off salon radio')
  assert.equal((await status())[0], true)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.getByRole('button', { name: 'Play salon motion' }).waitFor()
  for (const [width, height] of [
    [1440, 830],
    [1013, 901],
    [820, 680],
    [390, 844],
    [320, 740],
  ]) {
    await page.setViewportSize({ width, height })
    assert.ok(
      await page.evaluate(() => {
        const shell = document.querySelector('.screenScroll')
        return document.body.scrollWidth <= innerWidth + 1 && shell.scrollWidth <= shell.clientWidth + 1
      }),
      'Overflow at ' + width,
    )
  }
  await page.close()
  // A fresh narrow viewport exercises the lower-memory lighting shader.
  // Resizing the desktop scene keeps its original render target format.
  const phone = await openShop(false, { width: 390, height: 844 })
  const sheet = phone.getByRole('button', { name: 'Resize haircut sheet' })
  await sheet.click()
  await phone.getByRole('button', { name: 'Return to floating window' }).waitFor({ timeout: 4000 })
  await sheet.click()
  await phone.getByRole('button', { name: 'Enlarge haircut window' }).waitFor({ timeout: 4000 })
  await phone.waitForTimeout(240)
  const cast = phone.locator('canvas.shopCast')
  const wideFrame = await cast.screenshot()
  await phone.getByRole('button', { name: 'Close-up salon view' }).click()
  await phone.waitForTimeout(320)
  assert.ok(!wideFrame.equals(await cast.screenshot()), 'The mobile camera should render another frame')
  assert.equal(await cast.evaluate((el) => el.getContext('webgl2').getError()), 0)
  await phone.close()
  const fallback = await openShop(true)
  await fallback.waitForFunction(() => document.querySelector('video.shopPoster')?.currentTime > 0)
  await fallback.getByRole('button', { name: 'Pause salon motion' }).click()
  assert.ok(await fallback.locator('video.shopPoster').evaluate((el) => el.paused))
  assert.deepEqual(errors, [])
  console.log(
    '3D foreground, close-up, pause, TV, music, panel, reduced motion and non-WebGL playback OK',
  )
} finally {
  await browser.close()
}
