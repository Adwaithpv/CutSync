import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--disable-background-networking', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
})
const origin = (process.env.CUTSYNC_ORIGIN || 'http://127.0.0.1:4811') + '/'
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
  const bounds = await shop.boundingBox()
  assert.deepEqual(bounds, { x: 0, y: 0, width: 1200, height: 820 }, 'The shop must fill the viewport')
  const deck = page.locator('audio')
  const status = () => deck.evaluate((el) => [el.paused, el.volume, el.loop])
  const frame = () => page.screenshot({ clip: { x: 60, y: 180, width: 380, height: 330 } })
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
  // Things in the shop answer to a click.
  const label = page.locator('[data-anchor="prop:radio"]')
  const spot = await label.evaluate((el) => [
    parseFloat(el.style.getPropertyValue('--ax')),
    parseFloat(el.style.getPropertyValue('--ay')) + 26,
  ])
  await page.mouse.move(...spot)
  await page.locator('[data-anchor="prop:radio"].on').waitFor()
  await page.mouse.click(...spot)
  await page.waitForFunction(() => document.querySelector('audio').paused)
  await page.mouse.click(...spot)
  await page.waitForFunction(() => !document.querySelector('audio').paused)
  await click('Use sample')
  await page.getByRole('button', { name: 'Find my style' }).waitFor()
  await click('All')
  // Every cut is a picture on the board, clear of the panels.
  await page.waitForTimeout(2200)
  const tiles = await page.locator('.looks .tile').evaluateAll((all) =>
    all.map((el) => {
      const r = el.getBoundingClientRect()
      const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
      return r.width > 44 && r.height > 44 && el.contains(hit)
    }),
  )
  assert.deepEqual(tiles, Array(12).fill(true), 'Each framed cut can be selected')
  await page.getByRole('button', { name: 'Buzz cut' }).click()
  await page.locator('.cutting').waitFor()
  await page.locator('.previewStep').waitFor()
  await page.waitForTimeout(2200)
  const glass = await page.locator('.compareStage').boundingBox()
  assert.ok(
    Math.abs(glass.width - glass.height) < 8 && glass.width > 300,
    'The preview fills the mirror',
  )
  await click('Create barber plan')
  await page.waitForTimeout(2200)
  const pins = await page
    .locator('.leaders circle')
    .evaluateAll((all) =>
      all.map((el) => [Number(el.getAttribute('cx')), Number(el.getAttribute('cy'))]),
    )
  assert.equal(pins.length, 5)
  for (const [x, y] of pins) assert.ok(x > 300 && x < 900 && y > 80 && y < 640, 'Pins sit on the head')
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
  const cast = phone.locator('canvas.shopCast')
  const empty = await cast.screenshot()
  await phone.getByRole('button', { name: 'Use sample', exact: true }).click()
  await phone.getByRole('button', { name: 'Find my style' }).waitFor()
  await phone.waitForTimeout(600)
  assert.ok(!empty.equals(await cast.screenshot()), 'The camera should move to the customer')
  assert.equal(await cast.evaluate((el) => el.getContext('webgl2').getError()), 0)
  await phone.close()
  const fallback = await openShop(true)
  await fallback.waitForFunction(() => document.querySelector('video.shopPoster')?.currentTime > 0)
  await fallback.getByRole('button', { name: 'Pause salon motion' }).click()
  assert.ok(await fallback.locator('video.shopPoster').evaluate((el) => el.paused))
  await fallback.getByRole('button', { name: 'Use sample', exact: true }).click()
  await fallback.getByRole('button', { name: 'All', exact: true }).click()
  assert.equal(await fallback.locator('.looks .tile img:visible').count(), 12)
  assert.deepEqual(errors, [])
  console.log(
    '3D shop, props, wall of cuts, mirror, pinned plan, pause, TV, music, reduced motion and non-WebGL playback OK',
  )
} finally {
  await browser.close()
}
