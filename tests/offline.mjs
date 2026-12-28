import assert from 'node:assert/strict'
import { once } from 'node:events'
import express from 'express'
import { chromium } from 'playwright-core'

// Plan at home, lose the signal, then go through the haircut at the salon.
const app = express()
app.use('/CutSync', express.static('dist-pages'))
const server = app.listen(0, '127.0.0.1')
await once(server, 'listening')
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--disable-background-networking', '--autoplay-policy=no-user-gesture-required'],
})
const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
page.setDefaultTimeout(30000)
const issues = []
page.on('pageerror', (error) => issues.push(error.message))
await page.addInitScript(() => {
  const play = HTMLMediaElement.prototype.play
  HTMLMediaElement.prototype.play = async function () {
    await play.apply(this)
    window.heard = this.src
  }
})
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
  // So are the plan's lines in the barber's language.
  await page.waitForFunction(
    async () =>
      (await (await caches.open('cutsync-shop-1')).keys()).filter((r) => /voices\/.+\.mp3$/.test(r.url))
        .length >= 5,
    null,
    { polling: 500 },
  )
  await page.waitForTimeout(1500)
  server.close()
  server.closeAllConnections()
  await page.reload()
  await page.locator('.visitTicket').click()
  await page.locator('.chairBtns .listen').click()
  await page.waitForFunction(() => window.heard?.startsWith('blob:'))
  await page.locator('.chairBtns .listen').click()
  await page.locator('.chairBtns .ok').click()
  for (const yes of await page.locator('.agreeBtns button').all()) await yes.click()
  for (let i = 0; i < 3; i++) await page.locator('.chairBtns .ok').click()
  await page.getByText('All three checks completed').waitFor()
  await page.locator('.shopPhoto[data-renderer=live]').waitFor()
  assert.deepEqual(issues, [])
  console.log('Passed the haircut at a salon without a signal')
} finally {
  await browser.close()
  server.close()
}
