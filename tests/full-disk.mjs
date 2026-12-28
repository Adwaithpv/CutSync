import assert from 'node:assert/strict'
import { once } from 'node:events'
import { readFile } from 'node:fs/promises'
import express from 'express'
import { chromium } from 'playwright-core'

// The offline worker keeps copies of files. On a full disk Chrome refuses the
// large ones, and some browsers allow no storage at all. Photos must still work.
const worker = await readFile(process.argv[2] || 'public/sw.js', 'utf8')
const disks = {
  full: `const put = Cache.prototype.put
Cache.prototype.put = async function (key, answer) {
  const body = await answer.arrayBuffer()
  if (body.byteLength > 4e6)
    throw new DOMException('Cache.put() encountered a network error', 'NetworkError')
  return put.call(this, key, new Response(body, answer))
}
Cache.prototype.add = async function (url) {
  return this.put(url, await fetch(url))
}
`,
  closed: `for (const name of ['open', 'match', 'keys'])
  CacheStorage.prototype[name] = async () => {
    throw new DOMException('No storage', 'SecurityError')
  }
`,
}
const browser = await chromium.launch({
  channel: 'chrome',
  // The 3D shop has its own tests. Without it, this one runs on a small computer too.
  args: ['--disable-background-networking', '--disable-3d-apis'],
})
async function visit(disk) {
  const app = express()
  app.get('/CutSync/sw.js', (_, res) => res.type('js').send(disks[disk] + worker))
  app.use('/CutSync', express.static('dist-pages'))
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const context = await browser.newContext()
  const page = await context.newPage()
  page.setDefaultTimeout(45000)
  const issues = []
  page.on('pageerror', (error) => issues.push(error.message))
  context.on('requestfailed', (r) => issues.push(r.failure()?.errorText + ' ' + r.url()))
  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  try {
    await page.goto('http://127.0.0.1:' + server.address().port + '/CutSync/')
    await page.waitForFunction(() => navigator.serviceWorker.controller)
    // Every file now passes through the worker, the page itself included.
    await page.reload()
    issues.length = 0
    await click('Use sample')
    await click('Change photo')
    await page.getByLabel('Choose portrait').setInputFiles('public/styles/model.png')
    await click('Scan my hair')
    const scan = page.getByRole('dialog', { name: 'Scan my hair' })
    await scan.getByLabel('Upload side photo').setInputFiles('public/angles/side.jpg')
    await scan.getByLabel('Upload top photo').setInputFiles('public/angles/crown.jpg')
    await click('Analyse hair')
    await click('Use these details')
    await page.locator('[name=hair-length]').selectOption('medium')
    await click('All')
    await click('Textured crop')
    await page.locator('img.after[src^="data:image/png"]').waitFor()
    const vision = await page.evaluate(() =>
      performance
        .getEntriesByType('resource')
        .filter((r) => /vision_wasm|multiclass/.test(r.name))
        .map((r) => r.workerStart > 0),
    )
    assert.ok(vision.length > 1 && vision.every(Boolean), 'The photo reader must come through the worker')
    assert.deepEqual(issues, [])
    console.log('Passed a photo preview with a ' + disk + ' disk')
  } catch (error) {
    console.error(disk, issues)
    throw error
  } finally {
    await context.close()
    server.close()
  }
}
try {
  for (const disk of Object.keys(disks)) await visit(disk)
} finally {
  await browser.close()
}
