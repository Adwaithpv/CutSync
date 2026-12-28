// A visit by touch on phones as short as their browser bars leave them.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

const site = process.env.CUTSYNC_ORIGIN || 'http://127.0.0.1:4811'
const sizes = [
  [412, 839],
  [430, 740],
  [393, 659],
  [360, 640],
  [320, 658],
  [375, 553],
]
const browser = await chromium.launch({ channel: 'chrome', args: ['--disable-background-networking'] })
const context = await browser.newContext({
  viewport: { width: 393, height: 659 },
  isMobile: true,
  hasTouch: true,
  reducedMotion: 'reduce',
  serviceWorkers: 'block',
})
const page = await context.newPage()
page.setDefaultTimeout(20000)
const wrong = []
page.on('pageerror', (e) => wrong.push(e.message))
const tap = (name) => page.getByRole('button', { name, exact: true }).first().tap()

/** Looks at the same screen on every phone, and lists what cannot be reached. */
async function look(name, picture) {
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(350)
    const found = await page.evaluate((picture) => {
      const out = []
      const box = (el) => el.getBoundingClientRect()
      const shell = document.querySelector('.screenScroll')
      if (document.body.scrollWidth > innerWidth + 1 || shell.scrollWidth > shell.clientWidth + 1)
        out.push('sideways')
      const brand = document.querySelector('.brand')
      const range = document.createRange()
      range.selectNodeContents(brand)
      if (box(range).right > box(document.querySelector('.barTools')).left + 1) out.push('logo covered')
      for (const el of document.querySelectorAll('.barTools button, .compareStage button')) {
        const r = box(el)
        if (!r.width) continue
        const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
        const frame = el.closest('.compareStage')
        if (!el.contains(hit) || (frame && r.right > box(frame).right + 1))
          out.push('cannot tap ' + (el.getAttribute('aria-label') || el.innerText))
      }
      const row = document.querySelector('.viewTabs')
      if (row) {
        const on = row.querySelector('[aria-pressed="true"]')
        const r = box(row)
        // At the end nothing is chosen: the customer gets up from the chair.
        const a = on ? box(on) : r
        if (a.left < r.left - 1 || a.right > r.right + 1 || a.top < r.top - 1 || a.bottom > r.bottom + 1)
          out.push('chosen view hidden')
        // Shorter phones have the views beside the picture, with room for each.
        if (innerHeight <= 760)
          for (const el of row.children)
            if (box(el).right > r.right + 1 || el.scrollWidth > el.clientWidth + 1)
              out.push('cut off: ' + el.innerText)
            else if (box(el).width < 34 || box(el).height < 34) out.push('narrow: ' + el.innerText)
      }
      const cut = document.querySelector('.bigCut')
      if (picture) {
        // The larger of the two measures a phone can spare, less the views.
        const least = Math.min(innerWidth * 0.45, innerHeight * 0.27)
        if (box(cut).width < least) out.push(`small picture ${Math.round(box(cut).width)}`)
        if (row && box(row).right > box(cut).left + 1 && box(row).top < box(cut).bottom - 1)
          out.push('views over the picture')
      }
      return out
    }, picture)
    if (found.length) wrong.push(`${name} ${width}x${height}: ${found.join(', ')}`)
  }
  await page.setViewportSize({ width: 393, height: 659 })
}

try {
  await page.goto(site + '/')
  await page.locator('.shopPhoto[data-renderer="live"]').waitFor()
  await look('start')
  // The short way: a language, a cut, and the phone can be passed across.
  await page.locator('.chairNow').tap()
  await page.locator('.speaks input[value="ta-IN"]').tap()
  await look('chair')
  await tap('Buzz cut')
  await page.locator('.viewTabs span[lang="ta-IN"]').first().waitFor()
  await look('chair plan', true)
  await tap('More')
  await tap('Choose another cut')
  await tap('Wolf cut')
  await page.locator('.bigCut img[src*="wolf"]').waitFor()
  await page.reload()
  await page.locator('.shopPhoto[data-renderer="live"]').waitFor()
  // The second pick replaced the first, and waits on the first screen.
  await page.locator('.visitTicket').getByText('Wolf cut').waitFor()
  assert.equal(await page.locator('.savedAccess small').innerText(), '1')
  await tap('Use sample')
  await tap('All')
  await tap('Textured crop')
  await page.locator('.previewStep').waitFor()
  await page.waitForTimeout(1500)
  await look('preview')
  await tap('Create barber plan')
  await tap('I’m at the salon')
  for (const language of ['kn-IN', 'ta-IN', 'gu-IN', 'pa-IN', 'or-IN', 'hi-IN']) {
    await page.locator('.languages select').last().selectOption(language)
    await page.locator(`.viewTabs span[lang="${language}"]`).first().waitFor()
    await look('salon ' + language, true)
  }
  await page.locator('.chairBtns .ok').tap()
  for (const yes of await page.locator('.agreeBtns button').all()) await yes.tap()
  await page.locator('.checkPanel').waitFor()
  await page.waitForTimeout(600)
  // The heading is whole, and the answer is in reach without scrolling.
  const [shell, title, answer] = await Promise.all(
    ['.screenScroll', '.sheet .headline', '.checkPanel .ok'].map((s) =>
      page.locator(s).first().boundingBox(),
    ),
  )
  if (title.y < shell.y) wrong.push('the heading is cut in half')
  if (answer.y + answer.height > 659) wrong.push('the answer is below the screen')
  await look('cut', true)
  for (let i = 0; i < 3; i++) await page.locator('.chairBtns .ok').tap()
  await page.getByText('All three checks completed').waitFor()
  await look('finish')
  assert.deepEqual(wrong, [])
  console.log('PASS a visit by touch on six phones')
} catch (e) {
  console.error([...wrong, e.message.split('\n')[0]].join('\n'))
  process.exitCode = 1
} finally {
  await browser.close()
}
