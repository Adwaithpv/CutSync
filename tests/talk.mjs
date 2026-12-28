import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

// Without a key: the sample talk, and a plan read aloud, both from recordings.
const site = process.env.CUTSYNC_ORIGIN || 'http://127.0.0.1:4811'
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--disable-background-networking', '--autoplay-policy=no-user-gesture-required'],
})
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' })
page.setDefaultTimeout(25000)
const issues = []
page.on('pageerror', (e) => issues.push(e.message))
page.on('request', (r) => {
  if (/\/api\/(speak|translate|interpret|consult|transcribe)/.test(r.url())) issues.push(r.url())
})
await page.addInitScript(() => {
  window.played = []
  const play = HTMLMediaElement.prototype.play
  HTMLMediaElement.prototype.play = async function (...a) {
    await play.apply(this, a)
    window.played.push(this.src.split(':')[0])
  }
})
const button = (name) => page.getByRole('button', { name, exact: true })
const plan = () => page.locator('.planLines').innerText()
try {
  await page.goto(site + '/')
  await button('Hear a sample talk').click()
  await button('Start the talk').click()
  const talk = page.getByRole('dialog', { name: 'Sample talk' })
  // The first turn is heard in full, the rest skips the sound.
  await talk.getByText('Should I use the zero machine on the sides?', { exact: false }).waitFor()
  await talk.getByText('The current plan keeps the scalp covered', { exact: false }).waitFor()
  assert.ok((await page.evaluate(() => window.played.length)) >= 2)
  await button('Keep my plan').click()
  await button('Skip the sound').click()
  await button('Skip the sound').click()
  await talk.getByText('Your plan would now say').waitFor()
  await button('Accept this change').click()
  await talk.getByText('What the barber hears').waitFor()
  await button('Skip the sound').click()
  await button('Close').click()
  assert.match(await plan(), /Cut the hair short only near the ears/)
  assert.match(await plan(), /Do not use the zero machine/)

  // The plan aloud, in a language few computers have a voice for.
  await page.locator('.languages select').last().selectOption('kn-IN')
  const before = await page.evaluate(() => window.played.length)
  await page.locator('.chairBtns .listen').click()
  await page.waitForFunction((n) => window.played.length > n, before)
  await page.locator('.chairBtns .listen').click()
  await button('More').click()
  await button('Monty’s cut map').click()
  await page.getByText(/Sarvam Bulbul/).waitFor()
  await button('Explain full cut').click()
  await page.waitForFunction((n) => window.played.length > n + 1, before)
  await button('Close').click()
  await page.locator('.chairBtns .talk').click()
  await page.getByRole('button', { name: /Hear a sample talk/ }).click()
  await button('Start the talk').waitFor()
  assert.deepEqual(issues, [])
  console.log('PASS sample talk and recorded voices')
} catch (e) {
  console.error(issues, e.message)
  process.exitCode = 1
} finally {
  await browser.close()
}
