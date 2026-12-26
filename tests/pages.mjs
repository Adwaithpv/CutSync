import assert from 'node:assert/strict'
import { once } from 'node:events'
import express from 'express'
import { chromium } from 'playwright-core'

// Exercise the shipped bundle from its subdirectory, with no API server.
// The deployed version can also be checked with npm run test:pages -- --live.
let server
let address = 'https://adwaithpv.github.io/CutSync/'
if (!process.argv.includes('--live')) {
  const app = express()
  app.use('/CutSync', express.static('dist-pages'))
  server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  address = 'http://127.0.0.1:' + server.address().port + '/CutSync/'
}
const browser = await chromium.launch({ channel: 'chrome', args: ['--disable-background-networking'] })
const page = await browser.newPage({ serviceWorkers: 'block' })
page.setDefaultTimeout(60000)
const issues = []
const click = (name) => page.getByRole('button', { name, exact: true }).click()
page.on('pageerror', (error) => issues.push(error.message))
page.on('response', (response) => {
  if (response.status() >= 400) issues.push(response.status() + ' ' + response.url())
})
await page.route('**/*', (route) => {
  const req = route.request()
  if (req.url().startsWith(address) && req.method() === 'GET') return route.continue()
  issues.push('Unexpected network request: ' + req.method() + ' ' + new URL(req.url()).pathname)
  return route.abort()
})
try {
  await page.goto(address)
  await page.locator('.shopPhoto[data-renderer=live]').waitFor()
  await click('Use sample')
  await click('All')
  await click('Buzz cut')
  await page.locator('img.after[src$="/previews/buzz.png"]').waitFor()
  await click('Change photo')
  await page.getByLabel('Choose portrait').setInputFiles('public/styles/model.png')
  await click('Scan my hair')
  const scan = page.getByRole('dialog', { name: 'Scan my hair' })
  await scan.getByLabel('Upload side photo').setInputFiles('public/angles/side.jpg')
  await scan.getByLabel('Upload top photo').setInputFiles('public/angles/crown.jpg')
  await click('Analyse hair')
  await click('Use these details')
  await page.getByRole('button', { name: 'Scan again' }).waitFor()
  assert.equal(await page.locator('[name=hair-length]').inputValue(), 'short')
  // Correct the estimate manually to exercise the transfer for a longer style.
  await page.locator('[name=hair-length]').selectOption('medium')
  await click('All')
  await click('Textured crop')
  await page.locator('img.after[src^="data:image/png"]').waitFor()
  await click('Face protection')
  assert.match(await page.getByRole('dialog').innerText(), /0 pixels changed/)
  await click('Close')
  await click('Create barber plan')
  await page.locator('.barberVisual').waitFor()
  assert.deepEqual(issues, [])
  console.log('Passed salon, sample, three photos, browser transfer, face check and plan at', address)
} catch (error) {
  console.error(issues, await page.locator('body').innerText())
  throw error
} finally {
  await browser.close()
  server?.close()
}
