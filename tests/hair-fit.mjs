import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { localLines } from '../src/plan.js'

// Use the actual local analysis and preview endpoints. Simulate a provider
// ignoring the shortlist so the browser's own eligibility check is exercised.
const origin = process.env.CUTSYNC_ORIGIN || 'http://127.0.0.1:4811'
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--disable-background-networking'],
})
try {
  const page = await browser.newPage({ serviceWorkers: 'block' })
  const dialog = page.getByRole('dialog')
  const button = (name, scope = page) => scope.getByRole('button', { name, exact: true })
  const click = (name, scope) => button(name, scope).click()
  const field = (name) => page.locator(`select[name="hair-${name}"]`)
  const pick = dialog.locator('.recHeading h3')
  const errors = []
  const requests = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.route('**/*', (route) => {
    const req = route.request()
    const url = new URL(req.url())
    if (url.origin !== origin) return route.abort()
    if (!url.pathname.startsWith('/api/')) return route.continue()
    if (url.pathname === '/api/status') return route.fulfill({ json: { vision: true, cloud: false } })
    if (['/api/analyze', '/api/transfer'].includes(url.pathname) && !req.headers()['x-sarvam-key'])
      return route.continue()
    if (url.pathname === '/api/recommend') {
      const { hair, styles } = req.postDataJSON()
      requests.push({ hair, styles })
      return route.fulfill({
        json: {
          shape: 'Oval',
          style: 'Modern quiff',
          reason: 'Rejected suggestion from the simulated provider.',
          observations: [],
        },
      })
    }
    errors.push('Unexpected API request to ' + url.pathname)
    return route.abort()
  })

  async function expectLongOptions(visible) {
    assert.equal(await button('For you').getAttribute('aria-pressed'), 'true')
    for (const name of ['Curtains', 'Modern quiff'])
      assert.equal(await button(name).isVisible(), visible, 'Unexpected eligibility for ' + name)
  }

  async function checkPlan(goal) {
    await click('Create barber plan')
    const lines = page.locator('.planLines .planLine [lang="en-IN"]')
    const expected = localLines({ top: 'keep', fringe: 'keep' }, 'en-IN')
    assert.equal(await lines.nth(0).innerText(), expected[0])
    if (goal) assert.equal(await lines.nth(3).innerText(), expected[3])
    await click('Back to preview')
    await click('Change style')
  }

  await page.goto(origin)
  await page.getByLabel('Choose portrait').setInputFiles('public/styles/buzz.png')
  const portrait = await page.locator('.photoProof img').getAttribute('src')
  await click('Enter manually')
  await button('Buzz cut').waitFor()
  assert.equal(await field('length').inputValue(), 'buzz')
  await expectLongOptions(false)
  await click('Find my style')
  await click('More volume', dialog)
  await click('Suggest a style', dialog)
  assert.equal(await pick.innerText(), 'Buzz cut')
  assert.ok((await dialog.locator('.stylePrint img').getAttribute('src')) === portrait)
  await click('Try this cut', dialog)
  await checkPlan(false)

  // Explicitly exploring a future cut must not authorize shortening the
  // current top or front in the instructions handed to the barber.
  await click('All')
  await click('Curtains')
  await page
    .locator('.previewStep')
    .getByText(/Grow first/i)
    .first()
    .waitFor()
  await checkPlan(true)
  assert.equal(await field('length').inputValue(), 'buzz')

  await page.setViewportSize({ width: 390, height: 844 })
  await click('For you')
  await field('length').selectOption('long')
  assert.ok(await button('Preview').isDisabled())
  assert.ok(await button('Barber plan').isDisabled())
  await click('Undo hair changes')
  assert.equal(await field('length').inputValue(), 'buzz')
  assert.ok(await button('Preview').isEnabled())
  await field('length').selectOption('long')
  await field('sides').selectOption('overEar')
  await field('texture').selectOption('wavy')
  await field('density').selectOption('full')
  await expectLongOptions(true)
  await field('density').selectOption('light')
  await expectLongOptions(false)
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
  assert.equal(requests.length, 0)

  await click('Settings')
  await dialog.getByLabel('Use Sarvam AI').check()
  await dialog.getByPlaceholder(/Enter key/).fill('intercepted-hair-fit-test')
  await click('Save settings', dialog)
  await click('Find my style')
  await dialog.getByLabel(/Send photo/).check()
  await click('Suggest a style', dialog)
  const alternative = await pick.innerText()
  assert.equal(requests.length, 1)
  const [{ hair, styles }] = requests
  assert.equal(hair.density, 'light')
  assert.equal(hair.length, 'long')
  assert.ok(!styles.includes('Curtains') && !styles.includes('Modern quiff'))
  assert.equal(alternative, 'Keep length · tidy edges')
  const from = await dialog.locator('.recHeading small').innerText()
  assert.ok(
    styles.some((name) => from === 'Adapted from ' + name),
    'Fallback must come from the eligible shortlist',
  )
  assert.ok((await dialog.locator('.stylePrint img').getAttribute('src')) === portrait)
  assert.doesNotMatch(await dialog.innerText(), /Rejected suggestion from the simulated provider/)
  assert.deepEqual(errors, [])
  console.log('Buzz length, grow-out plan, hair profile corrections and cloud restrictions OK')
} finally {
  await browser.close()
}
