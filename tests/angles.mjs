import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

// Exercise the real photo worker. Intercept every provider call and never
// forward the synthetic key to the loopback photo service.
const origin = process.env.CUTSYNC_ORIGIN || 'http://127.0.0.1:4811'
const key = 'intercepted-angle-test'
const browser = await chromium.launch({ channel: 'chrome', args: ['--disable-background-networking'] })
try {
  const page = await browser.newPage({ serviceWorkers: 'block' })
  const modal = page.getByRole('dialog')
  const scan = page.getByRole('dialog', { name: 'Scan my hair' })
  const button = (name, scope = page) => scope.getByRole('button', { name, exact: true })
  const click = (name, scope) => button(name, scope).click()
  const draft = (field) => scan.locator(`select[name="scan-${field}"]`)
  const accepted = (field) => page.locator(`select[name="hair-${field}"]`)
  const consent = scan.getByLabel(/Send all three photos to Sarvam/)
  const errors = []
  const requests = []
  let simulateFailure = false
  page.on('pageerror', (e) => errors.push(e.message))
  await page.route('**/*', (route) => {
    const req = route.request()
    const { origin: host, pathname } = new URL(req.url())
    if (host !== origin) {
      errors.push('Unexpected external request')
      return route.abort()
    }
    if (!pathname.startsWith('/api/')) return route.continue()
    if (pathname === '/api/status') return route.fulfill({ json: { vision: true, cloud: false } })
    const token = req.headers()['x-sarvam-key']
    if (pathname === '/api/analyze' && !token) return route.continue()
    if (pathname === '/api/hair-scan' || pathname === '/api/hair-opinion') {
      const data = req.postDataJSON()
      const cloud = pathname === '/api/hair-opinion'
      requests.push(pathname)
      if (cloud ? token !== key : token !== undefined) errors.push('Wrong key handling on ' + pathname)
      const images = [data.source, data.side, data.crown]
      if (new Set(images).size !== 3 || !images.every((s) => s?.startsWith('data:image/')))
        errors.push('Expected three independent inline views')
      if (cloud) {
        if (Object.keys(data).sort().join() !== 'crown,side,source') errors.push('Extra data sent')
        if (simulateFailure)
          return route.fulfill({ status: 502, json: { error: 'Provider temporarily unavailable' } })
        return route.fulfill({
          json: {
            hair: { length: 'short', sides: 'close', texture: 'straight', density: 'average' },
            confidence: { length: 'high', sides: 'high', texture: 'medium', density: 'medium' },
            evidence: 'Mock second opinion.',
          },
        })
      }
      if (!token) return route.continue()
    }
    errors.push('Unexpected API call or key on ' + pathname)
    return route.abort()
  })
  await page.addInitScript(() => {
    const fetch = window.fetch
    window.fetch = (url, options) => {
      if (url === '/api/hair-scan') window.scanSignal = options.signal
      return fetch(url, options)
    }
  })
  await page.goto(origin)
  await click('Settings')
  await modal.getByLabel('Use Sarvam AI').check()
  await modal.getByPlaceholder(/Enter key/).fill(key)
  await click('Save settings', modal)
  await page.getByLabel('Choose portrait').setInputFiles('public/styles/model.png')
  const front = await page.locator('.photoProof img').getAttribute('src')
  assert.ok(front.startsWith('data:image/'))

  async function angles(start) {
    await click(start)
    await scan.getByAltText('Side example').waitFor()
    await scan.getByAltText('Top example').waitFor()
    await scan.getByLabel('Upload side photo').setInputFiles('public/angles/side.jpg')
    if (start === 'Scan my hair') {
      await scan.getByLabel('Upload top photo').setInputFiles('public/angles/side.jpg')
      await scan.getByText(/Use a different angle/).waitFor()
      assert.equal(await button('Analyse hair', scan).count(), 0)
    }
    await scan.getByLabel('Upload top photo').setInputFiles('public/angles/crown.jpg')
    await consent.waitFor()
    assert.ok(!(await consent.isChecked()), 'Each scan needs separate consent')
  }
  async function analyse() {
    const [res] = await Promise.all([
      page.waitForResponse('**/api/hair-scan', { timeout: 100000 }),
      click('Analyse hair', scan),
    ])
    assert.ok(res.ok(), 'Local scan failed with status ' + res.status())
    await button('Use these details', scan).waitFor()
    return res.json()
  }

  await angles('Scan my hair')
  const local = await analyse()
  assert.deepEqual(requests, ['/api/hair-scan'])
  assert.ok(Object.values(local.hair).some((value) => value !== 'unknown'))
  for (const field of ['length', 'sides', 'texture', 'density']) {
    const uncertain =
      local.confidence[field] === 'low' || (field === 'texture' && local.hair.length === 'buzz')
    const expected = uncertain ? 'unknown' : local.hair[field]
    assert.equal(await draft(field).inputValue(), expected)
  }
  const correction = local.hair.texture === 'curly' ? 'wavy' : 'curly'
  await draft('texture').selectOption(correction)
  await click('Use these details', scan)
  await scan.waitFor({ state: 'detached' })
  await button('Scan again').waitFor()
  assert.equal(await accepted('texture').inputValue(), correction)
  assert.ok((await page.locator('.changeSource img').getAttribute('src')) === front)

  // Delay the local step. Closing the dialog must cancel the request before
  // the opt-in provider step, and keep the previously accepted details.
  let held
  await page.route(
    '**/api/hair-scan',
    (route) => {
      held = route
    },
    { times: 1 },
  )
  await angles('Scan again')
  await consent.check()
  await Promise.all([page.waitForRequest('**/api/hair-scan'), click('Analyse hair', scan)])
  await click('Close', scan)
  await page.waitForFunction(() => window.scanSignal?.aborted)
  await held.abort()
  assert.equal(await accepted('texture').inputValue(), correction)
  assert.deepEqual(requests, ['/api/hair-scan'])

  await page.setViewportSize({ width: 390, height: 844 })
  await angles('Scan again')
  await consent.check()
  await analyse()
  assert.deepEqual(requests, ['/api/hair-scan', '/api/hair-scan', '/api/hair-opinion'])
  assert.equal(await draft('texture').inputValue(), correction, 'Keep previous manual corrections')
  assert.ok(await scan.evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
  await draft('length').selectOption('buzz')
  await click('Use these details', scan)
  await scan.waitFor({ state: 'detached' })
  assert.equal(await accepted('length').inputValue(), 'buzz')
  assert.equal(await button('Curtains').isVisible(), false)

  // With a buzz tidy-up only the front image belongs in this saved cut.
  await click('Buzz cut')
  await click('Save cut')
  await click('Save cut', modal)
  await modal.waitFor({ state: 'detached' })
  const stored = await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const open = indexedDB.open('cutsync-v1')
      open.onsuccess = () => resolve(open.result)
      open.onerror = reject
    })
    const saved = await new Promise((resolve, reject) => {
      const get = db.transaction('looks').objectStore('looks').getAll()
      get.onsuccess = () => resolve(get.result[0])
      get.onerror = reject
    })
    db.close()
    const rest = JSON.stringify([
      saved,
      localStorage,
      sessionStorage,
      history.state,
      location.href,
    ]).replaceAll(saved.source, '')
    return {
      length: saved.hair.length,
      leaked: rest.includes('data:image/') || rest.includes('intercepted-angle-test'),
    }
  })
  assert.deepEqual(stored, { length: 'buzz', leaked: false })

  await click('Change photo')
  await page.getByLabel('Choose portrait').setInputFiles('public/styles/ivy.png')
  await click('Scan my hair')
  await click('Enter manually', scan)
  await scan.waitFor({ state: 'detached' })
  await button('Scan my hair').waitFor()
  await accepted('texture').selectOption('wavy')
  assert.equal(await accepted('texture').inputValue(), 'wavy')
  assert.deepEqual(requests, ['/api/hair-scan', '/api/hair-scan', '/api/hair-opinion'])

  // A second front-facing shot is not a side view. Reject it locally without
  // sending three photos, keep the good top view, then allow a replacement.
  await click('Scan my hair')
  await scan.getByLabel('Upload side photo').setInputFiles('public/styles/quiff.png')
  await scan.getByLabel('Upload top photo').setInputFiles('public/angles/crown.jpg')
  await consent.check()
  await click('Analyse hair', scan)
  await scan
    .getByRole('alert')
    .filter({ hasText: /side photo/i })
    .waitFor()
  assert.equal(requests.length, 4)
  assert.equal(requests.at(-1), '/api/hair-scan')
  await scan.getByLabel('Upload side photo').setInputFiles('public/angles/side.jpg')
  await consent.waitFor()
  assert.ok(!(await consent.isChecked()))
  simulateFailure = true
  await consent.check()
  const fallback = await analyse()
  await scan.getByText(/Showing the local estimates/).waitFor()
  assert.equal(await draft('texture').inputValue(), 'wavy')
  await click('Reset to photo estimates', scan)
  assert.equal(await draft('texture').inputValue(), fallback.hair.texture)
  await click('Back', scan)
  assert.ok(!(await consent.isChecked()))
  await click('Close', scan)
  assert.equal(await accepted('texture').inputValue(), 'wavy')
  assert.deepEqual(requests.slice(4), ['/api/hair-scan', '/api/hair-opinion'])
  assert.deepEqual(errors, [])
  console.log(
    'Three-angle scan, manual correction, consent, cancellation and temporary image privacy OK',
  )
} finally {
  await browser.close()
}
