import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'

// Use a bundled portrait through the normal upload flow. Only the style recommendation
// is simulated. Both successful fittings run through the local photo engine.
const origin = process.env.CUTSYNC_ORIGIN || 'http://127.0.0.1:4811'
const key = 'intercepted-recommendation-test'
const browser = await chromium.launch({ channel: 'chrome', args: ['--disable-background-networking'] })
try {
  const page = await browser.newPage({ serviceWorkers: 'block' })
  const dialog = page.getByRole('dialog')
  const print = dialog.locator('.recommendShow .stylePrint img')
  const button = (name, scope = page) => scope.getByRole('button', { name, exact: true })
  const click = (name, scope) => button(name, scope).click()
  const errors = []
  const recommendations = []
  let transfers = 0
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('request', (req) => {
    if (req.url() === origin + '/api/transfer') transfers++
  })
  await page.route('**/*', (route) => {
    const req = route.request()
    const url = new URL(req.url())
    if (url.origin !== origin) return route.abort()
    if (!url.pathname.startsWith('/api/')) return route.continue()
    if (url.pathname === '/api/status') return route.fulfill({ json: { vision: true, cloud: false } })
    if (url.pathname === '/api/recommend') {
      recommendations.push(req)
      return route.fulfill({
        json: {
          style: 'Curtains',
          shape: 'Oval',
          texture: 'Wavy',
          reason: 'Simulated recommendation for a centre part.',
          observations: [],
        },
      })
    }
    if (['/api/analyze', '/api/transfer'].includes(url.pathname) && !req.headers()['x-sarvam-key'])
      return route.continue()
    errors.push('Unexpected API call or key on ' + url.pathname)
    return route.abort()
  })
  await page.addInitScript(() => {
    const fetch = window.fetch
    window.fetch = (url, options) => {
      if (url === '/api/transfer') window.fitSignal = options.signal
      return fetch(url, options)
    }
  })
  await page.goto(origin)
  await page.getByLabel('Choose portrait').setInputFiles('public/styles/ivy.png')
  const portrait = await page.locator('.photoProof img').getAttribute('src')
  assert.ok(portrait.startsWith('data:image/'))
  await click('Enter manually')
  await button('Find my style').waitFor()
  assert.equal(transfers, 0)
  // Confirm reach, side length, texture and coverage for both candidate cuts.
  await page.locator('[name=hair-length]').selectOption('long')
  await page.locator('[name=hair-sides]').selectOption('overEar')
  await page.locator('[name=hair-texture]').selectOption('straight')
  await page.locator('[name=hair-density]').selectOption('full')

  // Compare decoded images by their exact encoded bytes, without dumping entire portraits
  // in assertion failures. A visually plausible catalogue image would otherwise pass.
  async function expectPhoto(img, src, description) {
    await img.waitFor()
    await img.evaluate((el) => el.decode())
    assert.ok((await img.getAttribute('src')) === src, description)
  }
  async function localPick() {
    await click('Find my style')
    await click('More volume', dialog)
    await click('Suggest a style', dialog)
    await dialog.getByText('Modern quiff', { exact: true }).waitFor()
  }
  async function expectUnfitted() {
    await expectPhoto(print, portrait, 'Show the upload while the fitting is unavailable')
    assert.ok(await button('Try this cut', dialog).isDisabled())
  }
  async function expectFitted(image) {
    await dialog.locator('button:enabled').filter({ hasText: 'Try this cut' }).waitFor()
    await expectPhoto(print, image, 'Monty should show the fitted portrait')
    assert.equal(await dialog.locator('.stylePrint [role=status]').textContent(), 'Your preview')
  }
  async function acceptFit(start, id) {
    const count = transfers
    const [response] = await Promise.all([
      page.waitForResponse('**/api/transfer', { timeout: 100000 }),
      start(),
    ])
    assert.ok(response.ok(), 'Local transfer failed with status ' + response.status())
    const request = response.request().postDataJSON()
    const ref = '/styles/' + id + '.png'
    const reference = 'data:image/png;base64,' + readFileSync('public' + ref, 'base64')
    assert.ok(request.source === portrait, 'The upload should be the target of the transfer')
    assert.ok(request.reference === reference, 'The selected style should supply only the hair')
    const fit = await response.json()
    assert.equal(fit.changedProtected, 0)
    assert.ok(fit.protectedPixels > 0)
    assert.ok(fit.image !== portrait && fit.image !== reference)
    await expectFitted(fit.image)
    await click('Try this cut', dialog)
    await expectPhoto(page.locator('.compare img.after'), fit.image, 'Preview must reuse the fit')
    await expectPhoto(page.locator('.compare img.before'), portrait, 'Keep the original for comparison')
    await click('Create barber plan')
    const card = page.locator('.barberVisual .cardPhoto img')
    await expectPhoto(card, fit.image, 'Barber should see the accepted fit')
    await click('reference', page.locator('.barberVisual .thumbs'))
    await expectPhoto(card, ref, 'Keep the catalogue reference separate')
    await click('Back to preview')
    await click('Change style')
    assert.equal(transfers, count + 1, 'Accepting a suggestion must not repeat the transfer')
    return fit
  }

  // Hold the first fit long enough to dismiss Monty before any response is available.
  let held
  await page.route(
    '**/api/transfer',
    (route) => {
      held = route
    },
    { times: 1 },
  )
  await Promise.all([page.waitForRequest('**/api/transfer'), localPick()])
  await expectUnfitted()
  await click('Close', dialog)
  await page.waitForFunction(() => window.fitSignal?.aborted)
  await held.abort()
  assert.ok(await button('Preview').isDisabled(), 'Closing should not accept a partial fitting')

  const first = await acceptFit(localPick, 'quiff')
  await localPick()
  await expectFitted(first.image)
  await click('Close', dialog)
  assert.equal(transfers, 2)
  assert.equal(recommendations.length, 0)

  await click('Settings')
  await dialog.getByLabel('Use Sarvam AI').check()
  await dialog.getByPlaceholder(/Enter key/).fill(key)
  await click('Save settings', dialog)
  await click('Find my style')
  const consent = dialog.getByLabel(/Send photo/)
  assert.equal(await consent.isChecked(), false)
  await consent.check()
  // A failed face check must never replace the portrait, even with a decodable image.
  await page.route(
    '**/api/transfer',
    (route) => route.fulfill({ json: { ...first, changedProtected: 1 } }),
    { times: 1 },
  )
  await click('Suggest a style', dialog)
  await dialog.getByText('Simulated recommendation for a centre part.').waitFor()
  await dialog.getByRole('alert').waitFor()
  await expectUnfitted()
  await acceptFit(() => click('Retry preview', dialog), 'curtains')
  assert.equal(transfers, 4)
  assert.equal(recommendations.length, 1, 'Retry should repeat only the local fitting')
  assert.equal(recommendations[0].headers()['x-sarvam-key'], key)
  assert.ok(recommendations[0].postDataJSON().source.startsWith('data:image/'))
  assert.deepEqual(errors, [])
  console.log(
    'Personal recommendations, cancellation, face-check retry, preview reuse and references OK',
  )
} finally {
  await browser.close()
}
