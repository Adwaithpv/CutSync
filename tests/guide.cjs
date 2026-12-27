const assert = require('node:assert/strict')
const { chromium } = require('playwright-core')
const site = process.env.CUTSYNC_ORIGIN || 'http://127.0.0.1:4811'

// A tenth of a second of mono silence. Chrome still needs to decode and play it.
function silence() {
  const wav = Buffer.alloc(44 + 1600)
  wav.write('RIFF')
  wav.writeUInt32LE(wav.length - 8, 4)
  wav.write('WAVEfmt ', 8)
  wav.writeUInt32LE(16, 16)
  wav.writeUInt16LE(1, 20)
  wav.writeUInt16LE(1, 22)
  wav.writeUInt32LE(8000, 24)
  wav.writeUInt32LE(16000, 28)
  wav.writeUInt16LE(2, 32)
  wav.writeUInt16LE(16, 34)
  wav.write('data', 36)
  wav.writeUInt32LE(wav.length - 44, 40)
  return 'data:audio/wav;base64,' + wav.toString('base64')
}

async function run() {
  const { styles } = await import('../src/data.js')
  const { guideFor } = await import('../src/cutGuide.js')
  const next = styles.find((style) => style.id === 'curtains')
  const copy = guideFor({ style: next })
  const hindi = [
    'बीच की माँग से बाल दोनों तरफ़ गिरते हैं।',
    'हल्के गीले बालों में माँग निकालें।',
    'मुझे माँग कहाँ से निकालनी चाहिए?',
  ]
  const browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--disable-background-networking', '--autoplay-policy=no-user-gesture-required'],
  })
  try {
    const page = await browser.newPage({
      viewport: { width: 1320, height: 860 },
      serviceWorkers: 'block',
    })
    page.setDefaultTimeout(12000)
    const dialog = page.locator('dialog[open]')
    const teaser = page.locator('.guideTeaser')
    const click = (name, scope = page) => scope.getByRole('button', { name, exact: true }).click()
    const errors = []
    const translations = []
    const playbacks = []
    const synthetic = 'mock-guide-only'
    page.on('pageerror', (error) => errors.push(error.message))
    await page.addInitScript(() => {
      const play = HTMLMediaElement.prototype.play
      HTMLMediaElement.prototype.play = async function (...args) {
        await play.apply(this, args)
        if (this.src.startsWith('data:audio/')) window.guidePlayed = true
      }
    })
    await page.route('**/api/*', (route) => {
      const request = route.request()
      const path = new URL(request.url()).pathname
      if (path === '/api/status') return route.fulfill({ json: { vision: true, cloud: false } })
      if (request.headers()['x-sarvam-key'] !== synthetic) errors.push('Missing test key on ' + path)
      const body = request.postDataJSON()
      if (path === '/api/translate') {
        translations.push(body)
        const text = Object.values(copy).reduce(
          (line, phrase, i) => line.replaceAll(phrase, hindi[i]),
          body.text,
        )
        return route.fulfill({ json: { text } })
      }
      if (path === '/api/speak') {
        playbacks.push(body)
        return route.fulfill({ json: { audio: silence() } })
      }
      errors.push('Unexpected request to ' + path)
      return route.abort()
    })

    await page.goto(site + '/')
    await click('Use sample')
    await page.locator('[name=hair-length]').selectOption('long')
    await page.locator('[name=hair-sides]').selectOption('overEar')
    await click('Textured crop')
    await click('After')
    const comparison = page.getByRole('slider', { name: 'Compare original with haircut' })
    assert.equal(await comparison.getAttribute('aria-valuenow'), '0')
    await click('Before')
    assert.equal(await comparison.getAttribute('aria-valuenow'), '100')
    await click('Compare')
    assert.equal(await comparison.getAttribute('aria-valuenow'), '46')
    await teaser.click()
    const initial = guideFor({ style: styles[0] })
    for (const phrase of Object.values(initial)) await dialog.getByText(phrase).waitFor()
    await click('Close', dialog)
    await dialog.waitFor({ state: 'detached' })
    await click('Change style')
    await click(next.name)
    await page.locator(`img.after[src="/previews/${next.id}.png"]`).waitFor()
    await teaser.click()
    for (const phrase of Object.values(copy)) await dialog.getByText(phrase).waitFor()
    assert.ok(!(await dialog.innerText()).includes(initial.intro))
    await page.keyboard.press('Escape')
    await dialog.waitFor({ state: 'detached' })
    assert.equal(translations.length + playbacks.length, 0)

    await click('Settings')
    await page.getByLabel('Use Sarvam AI').check()
    await page.getByPlaceholder(/Enter key/).fill(synthetic)
    await click('Save settings')
    await page.setViewportSize({ width: 390, height: 844 })
    await click('Change style')
    await click('All')
    for (const { name } of styles) {
      const tile = page.getByRole('button', { name, exact: true })
      assert.ok(await tile.isVisible(), 'Missing style on mobile: ' + name)
      const bounds = await tile.boundingBox()
      assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= 391, 'Style clipped on mobile: ' + name)
    }
    await click('Short')
    await click('Ivy League')
    await page.locator('img.after[src="/previews/ivy.png"]').waitFor()
    await click('Change style')
    await click('All')
    assert.equal(
      await page.getByRole('button', { name: 'Ivy League', exact: true }).getAttribute('aria-pressed'),
      'true',
    )
    await click('Long')
    await click(next.name)
    await page.locator('img.after[src="/previews/curtains.png"]').waitFor()
    await teaser.click()
    await dialog.locator('select').selectOption('hi-IN')
    for (const phrase of hindi) await dialog.getByText(phrase).waitFor()
    assert.ok(translations.length > 0)
    assert.ok(translations.every(({ from, to }) => from === 'en-IN' && to === 'hi-IN'))
    assert.ok(
      await dialog.evaluate((d) => d.scrollWidth <= d.clientWidth + 1),
      'Guide overflows on mobile',
    )
    await click('Listen', dialog)
    await page.waitForFunction(() => window.guidePlayed)
    assert.equal(playbacks.length, 1)
    assert.equal(playbacks[0].lang, 'hi-IN')
    assert.ok(playbacks[0].text.includes(hindi[0]))
    await click('Create barber plan', dialog)
    await dialog.waitFor({ state: 'detached' })
    await page.locator('.barberVisual').getByText(next.name, { exact: true }).waitFor()
    await page.locator('.planLines').waitFor()
    await click('Monty’s cut map')
    await click('Show Sides', dialog)
    await dialog
      .getByText(/without a fade/)
      .first()
      .waitFor()
    await click('Edit plan', dialog)
    await click('High fade', dialog)
    await click('Update plan', dialog)
    await click('Monty’s cut map')
    await click('Next area', dialog)
    assert.match(await dialog.locator('.mapDetail').innerText(), /Short hair reaches high/)
    assert.match(await dialog.locator('[lang="en-IN"]').innerText(), /until very high up/)
    await click('Show Skin fade', dialog)
    assert.match(await dialog.innerText(), /Skip the zero guard/)
    await click('Show Fringe', dialog)
    await click('Next area', dialog)
    await click('Next area', dialog)
    assert.match(await dialog.locator('.spokenCaption').innerText(), /centre part dry/)
    assert.match(await dialog.locator('.spokenCaption').innerText(), /माँग/)
    await click('Done', dialog)
    await dialog.waitFor({ state: 'detached' })
    assert.equal(await page.locator('.checkPanel').count(), 0)
    assert.deepEqual(errors, [])
    console.log(
      'Comparison, mobile style selection, Monty, translation, playback, cut map and edited plan OK',
    )
  } finally {
    await browser.close()
  }
}

run().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
