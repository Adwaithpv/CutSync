import assert from 'node:assert/strict'
import { once } from 'node:events'
import express from 'express'
import { chromium } from 'playwright-core'

// Plan at home, lose the signal, then go through the haircut at the salon.
const app = express()
app.use('/CutSync', express.static('dist-pages'))
const server = app.listen(0, '127.0.0.1')
await once(server, 'listening')
const browser = await chromium.launch({ channel: 'chrome', args: ['--disable-background-networking'] })
const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
page.setDefaultTimeout(30000)
const issues = []
page.on('pageerror', (error) => issues.push(error.message))
const click = (name) => page.getByRole('button', { name, exact: true }).click()
try {
  await page.goto('http://127.0.0.1:' + server.address().port + '/CutSync/')
  await page.locator('.shopPhoto[data-renderer=live]').waitFor()
  await click('Use sample')
  await click('All')
  await click('Buzz cut')
  await click('Create barber plan')
  await click('Save for the salon')
  await click('Save cut')
  // Everything the shop needs is stored soon after it has opened.
  await page.waitForFunction(
    async () =>
      (await (await caches.open('cutsync-shop-1')).keys()).filter((r) =>
        /(monty\.glb|customer-body\.bin)$/.test(r.url),
      ).length === 2,
    null,
    { polling: 500 },
  )
  await page.waitForTimeout(1500)
  server.close()
  server.closeAllConnections()
  await page.reload()
  await page.locator('.visitTicket').click()
  await click('Agree on cut')
  for (const box of await page.getByRole('checkbox').all()) await box.check()
  await click('Start checkpoints')
  for (let i = 0; i < 3; i++) await click('Both confirm')
  await page.getByText('All three checks completed').waitFor()
  await page.locator('.shopPhoto[data-renderer=live]').waitFor()
  assert.deepEqual(issues, [])
  console.log('Passed the haircut at a salon without a signal')
} finally {
  await browser.close()
  server.close()
}
