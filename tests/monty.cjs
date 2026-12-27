const assert = require('node:assert/strict')
const { chromium } = require('playwright-core')

// Give each clip a unique first sample, followed by soft, alternating bursts of
// unpitched noise. The actual WAV decoder, audio clock and mouth rig all run.
function fixture(id) {
  const rate = 16000
  const frames = rate * 1.4
  const wav = Buffer.alloc(44 + frames * 2)
  wav.write('RIFF')
  wav.writeUInt32LE(wav.length - 8, 4)
  wav.write('WAVEfmt ', 8)
  wav.writeUInt32LE(16, 16)
  wav.writeUInt16LE(1, 20)
  wav.writeUInt16LE(1, 22)
  wav.writeUInt32LE(rate, 24)
  wav.writeUInt32LE(rate * 2, 28)
  wav.writeUInt16LE(2, 32)
  wav.writeUInt16LE(16, 34)
  wav.write('data', 36)
  wav.writeUInt32LE(frames * 2, 40)
  wav.writeUInt16LE(id, 44)
  let noise = 1
  for (let i = 1; i < frames; ++i) {
    noise = (noise * 16807) % 2147483647
    const phase = (i / rate) % 0.34
    if (phase < 0.17) wav.writeInt16LE(Math.round((noise / 2147483647 - 0.5) * 13000), 44 + 2 * i)
  }
  return 'data:audio/wav;base64,' + wav.toString('base64')
}

function observeSpeaker() {
  // Record what played, not just which lines were prefetched. Sample the
  // visible marker and mouth only while the corresponding clip is advancing.
  window.montyTest = { clips: [], active: null }
  const nativePlay = HTMLMediaElement.prototype.play
  HTMLMediaElement.prototype.play = async function (...args) {
    await nativePlay.apply(this, args)
    if (!this.src.startsWith('data:audio/')) return
    const id = atob(this.src.split(',')[1]).charCodeAt(44)
    const probe = window.montyTest
    const clip = { id, areas: [], mouth: [], ended: false }
    probe.active = this
    // Every line plays on the same element, so follow the clip, not the element.
    probe.clip = clip
    probe.clips.push(clip)
    this.addEventListener(
      'ended',
      () => {
        clip.ended = true
      },
      { once: true },
    )
    const sample = () => {
      if (this.paused || this.ended || clip !== probe.clip) return
      const scene = document.querySelector('dialog[open] .montyScene')
      const mouth = scene?.querySelector('.montyMouth')
      if (this.currentTime > 0.12 && scene && !clip.areas.includes(scene.dataset.area))
        clip.areas.push(scene.dataset.area)
      if (mouth && clip.mouth.length < 6) {
        const pose = mouth.getAttribute('transform') || getComputedStyle(mouth).transform
        if (!clip.mouth.includes(pose)) clip.mouth.push(pose)
      }
      requestAnimationFrame(sample)
    }
    requestAnimationFrame(sample)
  }
}

async function run() {
  const { styles, planFor } = await import('../src/data.js')
  const { localLines } = await import('../src/plan.js')
  const hindi = localLines(planFor(styles[0]), 'hi-IN')
  const parts = ['top', 'sides', 'skin', 'fringe', 'neck']
  const key = 'monty-test-only'
  const spoken = []
  const errors = []
  const origin = process.env.CUTSYNC_ORIGIN || 'http://127.0.0.1:4811'
  const browser = await chromium.launch({
    headless: true,
    channel: 'chrome',
    args: ['--disable-background-networking', '--autoplay-policy=no-user-gesture-required'],
  })
  try {
    const page = await browser.newPage({
      viewport: { width: 1280, height: 820 },
      serviceWorkers: 'block',
      reducedMotion: 'no-preference',
    })
    page.setDefaultTimeout(15000)
    const dialog = page.locator('dialog[open]')
    const button = (name, scope = dialog) => scope.getByRole('button', { name, exact: true })
    const click = (name, scope) => button(name, scope).click()
    const actor = dialog.locator('svg.montyActor')
    const idle = () => page.waitForFunction(() => window.montyTest.active?.paused)
    const speaking = () => page.waitForFunction(() => window.montyTest.active?.paused === false)
    const onScreen = async () => {
      await actor.first().waitFor()
      assert.ok(await dialog.evaluate((d) => d.scrollWidth <= d.clientWidth + 1), 'Dialog overflows')
    }
    page.on('pageerror', (e) => errors.push(e.message))
    await page.addInitScript(observeSpeaker)
    await page.route('**/*', (route) => {
      const req = route.request()
      const url = new URL(req.url())
      if (url.origin !== origin) return route.abort()
      if (!url.pathname.startsWith('/api/')) return route.continue()
      if (url.pathname === '/api/status') return route.fulfill({ json: { vision: true, cloud: false } })
      if (req.headers()['x-sarvam-key'] !== key) errors.push('Missing test key on ' + url.pathname)
      const body = req.postDataJSON()
      if (url.pathname === '/api/speak') {
        const id = spoken.push(body)
        return route.fulfill({ json: { audio: fixture(id) } })
      }
      if (url.pathname === '/api/recommend') {
        if (!body.source.startsWith('data:image/')) errors.push('Missing sample portrait')
        return route.fulfill({
          json: {
            style: 'Modern quiff',
            shape: 'Oval',
            texture: 'Wavy',
            reason: 'The longer front gives you more volume.',
            observations: ['Lift the front at the roots.'],
          },
        })
      }
      errors.push('Unexpected request to ' + url.pathname)
      return route.abort()
    })

    await page.goto(origin + '/')
    await click('Settings', page)
    await dialog.getByLabel('Use Sarvam AI').check()
    await dialog.getByPlaceholder(/Enter key/).fill(key)
    await click('Save settings')
    await click('Use sample', page)
    await page.locator('[name=hair-length]').selectOption('medium')
    await page.locator('[name=hair-density]').selectOption('full')
    await click('Textured crop', page)
    await click('Create barber plan', page)
    await click('Monty’s cut map', page)
    await onScreen()
    assert.equal(spoken.length, 0)
    await click('Explain full cut')
    await speaking()
    await click('Pause')
    await idle()
    await click('Resume')
    await speaking()
    await click('Stop')
    await idle()
    await page.evaluate(() => {
      window.montyTest.clips = []
    })

    await click('Explain full cut')
    await page.waitForFunction(() => window.montyTest.clips.filter((c) => c.ended).length >= 5)
    const clips = await page.evaluate(() => window.montyTest.clips)
    assert.deepEqual(
      clips.map((c) => spoken[c.id - 1].text),
      hindi,
    )
    assert.ok(clips.every((c) => spoken[c.id - 1].lang === 'hi-IN'))
    assert.deepEqual(
      clips.map((c) => c.areas),
      parts.map((part) => [part]),
    )
    assert.ok(
      clips.every((c) => c.mouth.length > 1),
      'Mouth should move during each line',
    )
    await click('Show Sides')
    await dialog.locator('.montyScene[data-area="sides"]').waitFor()
    await dialog.getByText(hindi[1], { exact: true }).first().waitFor()
    await click('Show Neckline')
    await dialog.locator('.montyScene[data-area="neck"]').waitFor()
    await dialog.getByText(hindi[4], { exact: true }).first().waitFor()
    await click('Explain full cut')
    await speaking()
    await page.keyboard.press('Escape')
    await dialog.waitFor({ state: 'detached' })
    await idle()
    assert.equal(await page.locator('.checkPanel').count(), 0)

    await page.setViewportSize({ width: 390, height: 844 })
    await click('Back to preview', page)
    await click('Change style', page)
    await click('Find my style', page)
    await dialog.getByLabel(/Send photo/).check()
    await click('Suggest a style')
    await dialog.getByText('Modern quiff', { exact: true }).first().waitFor()
    await onScreen()
    await click('Hear recommendation')
    await page.waitForFunction(() => {
      const clip = window.montyTest.clips.at(-1)
      return clip?.areas.includes('style') && clip.mouth.length > 1
    })
    const recommendation = spoken[(await page.evaluate(() => window.montyTest.clips.at(-1).id)) - 1]
    assert.equal(recommendation.lang, 'en-IN')
    assert.match(recommendation.text, /modern quiff/i)
    await click('Close')
    await idle()
    assert.deepEqual(errors, [])
    console.log(
      'Monty playback controls, Hindi speech order, cut markers, mouth motion, close and recommendation OK',
    )
  } finally {
    await browser.close()
  }
}

run().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
