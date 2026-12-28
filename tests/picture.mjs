// The salon screen for a barber who would rather look than read: the haircut
// first, other sides by a tap, and whole sentences in the barber's language.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright-core'

const origin = process.env.CUTSYNC_ORIGIN || 'http://127.0.0.1:4811'
await mkdir('test-results', { recursive: true })
const browser = await chromium.launch({ headless: true, channel: 'chrome' })
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' })
page.setDefaultTimeout(20000)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
const click = (name) => page.getByRole('button', { name, exact: true }).first().click()
const box = (selector) => page.locator(selector).first().boundingBox()
try {
  await page.goto(origin)
  await page.locator('.shopPhoto[data-renderer="live"]').waitFor()
  await click('Use sample')
  await page.locator('[name=hair-length]').selectOption('medium')
  await page.locator('[name=hair-sides]').selectOption('full')
  await click('All')
  await click('Ivy League')
  await page.locator('.previewStep').waitFor()
  await click('Create barber plan')
  assert.equal(await page.locator('.haircutView').count(), 0, 'The picture is for the salon')
  await click('I’m at the salon')
  const picture = page.locator('.haircutView .bigCut img')
  await picture.waitFor()
  const shown = await box('.bigCut')
  assert.ok(shown.width > 180 && shown.height > 180, 'The haircut is large')
  assert.ok(shown.y + shown.height < (await box('.planLine')).y, 'The haircut comes before the steps')
  const goal = await picture.getAttribute('src')

  await page.locator('[data-view="back"]').click()
  assert.equal(await picture.count(), 0, 'The customer in the chair shows the back')
  await page.locator('.onModel').waitFor()
  await page.locator('[data-view="original"]').click()
  assert.notEqual(await picture.getAttribute('src'), goal)
  await page.locator('[data-view="preview"]').click()
  assert.equal(await picture.getAttribute('src'), goal)
  await page.locator('.bigCut').click()
  await page.locator('dialog[open]').waitFor()
  await page.keyboard.press('Escape')
  await page.locator('dialog[open]').waitFor({ state: 'detached' })

  // A step shows its part of the head instead of opening the editor.
  await page.locator('.planLine').nth(4).click()
  assert.equal(await page.locator('dialog[open]').count(), 0)
  await page.locator('.planLine.shown[data-tag="neck"]').waitFor()
  assert.equal(await page.locator('.planLine .partIcon').count(), 5)

  // Every step can be read in full, whatever the language and the screen.
  for (const [width, height] of [
    [320, 640],
    [390, 844],
    [820, 1180],
    [1013, 901],
    [1280, 680],
    [1440, 830],
  ]) {
    await page.setViewportSize({ width, height })
    for (const language of ['en-IN', 'hi-IN', 'kn-IN', 'ta-IN', 'gu-IN', 'pa-IN', 'or-IN']) {
      await page.locator('.languages select').last().selectOption(language)
      await page.locator(`.planLine strong[lang="${language}"]`).first().waitFor()
      const cut = await page.evaluate(() => {
        const wrong = []
        const lines = [...document.querySelectorAll('.planLine')]
        const boxes = lines.map((el) => el.getBoundingClientRect())
        lines.forEach((el, i) => {
          const text = el.querySelector('strong').getBoundingClientRect()
          if (text.bottom > boxes[i].bottom + 1 || text.right > boxes[i].right + 1)
            wrong.push('cut off ' + i)
          boxes.forEach((b, j) => {
            const a = boxes[i]
            if (
              j > i &&
              a.left < b.right &&
              b.left < a.right &&
              a.top < b.bottom - 2 &&
              b.top < a.bottom - 2
            )
              wrong.push(`overlap ${i} ${j}`)
          })
        })
        const panel = document.querySelector('.sheet').getBoundingClientRect()
        if (panel.height)
          boxes.forEach((b, i) => b.bottom > panel.top + 2 && wrong.push('under the panel ' + i))
        const agree = document.querySelector('.consultBtns .primary').getBoundingClientRect()
        if (agree.bottom > innerHeight + 1) wrong.push('agree is off the screen')
        const shell = document.querySelector('.screenScroll')
        if (shell.scrollWidth > shell.clientWidth + 1) wrong.push('sideways')
        return wrong
      })
      if (cut.length) errors.push(`${width}x${height} ${language}: ${cut.join(', ')}`)
    }
    await page.screenshot({ path: `test-results/picture-${width}.jpg`, quality: 80 })
  }
  assert.deepEqual(errors, [])
  console.log('picture first, views, steps by part and full sentences ok')
} finally {
  await browser.close()
}
