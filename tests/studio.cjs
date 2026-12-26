const { chromium } = require('playwright-core'),
  fs = require('fs'),
  assert = require('node:assert/strict'),
  path = require('path')
;(async () => {
  const browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: [
      '--disable-background-networking',
      '--disable-dev-shm-usage',
      '--use-fake-ui-for-media-stream',
      '--use-fake-device-for-media-stream',
    ],
  })
  const p = await browser.newPage({ viewport: { width: 1300, height: 830 } }),
    issues = []
  p.setDefaultTimeout(20000)
  const click = (name, loc = p) => loc.getByRole('button', { name, exact: true }).click()
  const dialog = p.locator('dialog'),
    byText = (t) => p.getByText(t, { exact: true }),
    form = path.resolve('public/styles')
  const upload = async (name) => {
    await p.locator('dialog input[type=file]').setInputFiles(path.join(form, name + '.png'))
    await p.waitForFunction(() => !document.querySelector('dialog') && !document.querySelector('.busy'))
  }
  p.on('pageerror', (e) => issues.push(e.message))
  p.on('response', (res) => {
    if (res.status() >= 400) issues.push(res.url() + ' ' + res.status())
  })
  p.on('console', (m) => {
    if (m.type() === 'error') console.log('console', m.text())
  })
  fs.mkdirSync('test-results', { recursive: true })
  async function snap(key) {
    await p.screenshot({ path: 'test-results/' + key + '.png', fullPage: true })
  }
  try {
    await p.goto('http://127.0.0.1:4811/')
    await click('Settings')
    await byText('Photo engine ready').waitFor()
    await click('Close')
    const split = p.locator('.splitter')
    await split.press('ArrowRight')
    assert.equal(await split.getAttribute('aria-valuenow'), '51')
    await click('View all 12')
    await click('Long')
    await click('Wolf cut', dialog)
    await p.locator('img[src="/previews/wolf.png"]').waitFor()
    await click('Previous styles')
    await click('Textured crop')
    await click('Full screen')
    await click('Close')
    await click('Change photo')
    await click('Use camera')
    await p.getByRole('button', { name: 'Capture' }).waitFor()
    await p.waitForFunction(() => document.querySelector('video')?.readyState > 1)
    await click('Back')
    await upload('ivy')
    await p.locator('img.after[src^="data:"]').waitFor()
    console.log('selfie ok')
    await p.locator('.uploadTile').click()
    await p.locator('dialog input[type=file]').setInputFiles(path.join(form, 'quiff.png'))
    await click('Try on this cut')
    await dialog.waitFor({ state: 'detached' })
    await p.locator('.isCustom').waitFor()
    await click('Adjust fit')
    await p.locator('dialog input[type=range]').first().press('ArrowRight')
    await p.locator('dialog input[type=checkbox]').uncheck()
    await click('Apply changes')
    await dialog.waitFor({ state: 'detached' })
    await p.locator('.underPic button').click()
    assert.match(await dialog.innerText(), /0 pixels changed/)
    await click('Close')
    const dl = p.waitForEvent('download')
    await click('Download preview')
    assert.match((await dl).suggestedFilename(), /\.png$/)
    await click('Find my style')
    await click('More volume')
    await click('Suggest a style')
    await dialog.getByText('Modern quiff').waitFor()
    await click('Close')
    console.log('custom reference, fitting, face lock, download, recommendation ok')
    await click('Create barber plan')
    assert.match(await p.locator('.barberVisual p').innerText(), /Closest outline.*Modern quiff/)
    await click('Edit plan')
    await click('Low taper')
    await click('Keep length', dialog.locator('.editField').first())
    await p.locator('dialog textarea').fill('No razor please.')
    await click('Update plan')
    await click('Discuss a change')
    await click('Neeche se zero kar dete hain')
    await click('Review')
    await dialog.locator('.error').first().waitFor()
    await snap('conflict')
    await click('Keep plan')
    await click('Discuss a change')
    await click('Round the neckline')
    await click('Review')
    await click('Accept change')
    assert.match(await p.locator('.planLines').innerText(), /Round off/)
    await p.locator('select').last().selectOption('kn-IN')
    assert.match(await p.locator('.planLines').innerText(), /[\u0c80-\u0cff]/)
    await p.locator('select').last().selectOption('ta-IN')
    assert.match(await p.locator('.planLines').innerText(), /[\u0b80-\u0bff]/)
    console.log('barber discussion, conflict & accepted change, languages ok')
    await click('Angle')
    await upload('part')
    await click('Agree on cut')
    assert.equal(await dialog.getByRole('button', { name: 'Start checkpoints' }).isDisabled(), true)
    for (const box of await dialog.getByRole('checkbox').all()) await box.check()
    await click('Start checkpoints')
    for (let i = 0; i < 3; i++) await click('Both confirm')
    await click('Final photo')
    await upload('quiff')
    await p.locator('.checkPanel').getByText('Save cut').click()
    await p.locator('dialog input').fill('My summer cut')
    await click('Save cut', dialog)
    await dialog.waitFor({ state: 'detached' })
    await p.reload()
    await p.locator('nav button').nth(2).click()
    await byText('My summer cut').waitFor()
    await click('Open barber plan')
    await p.getByText(/All three checks completed/).waitFor()
    await p.pdf({
      path: 'test-results/sample-plan.pdf',
      format: 'A4',
      margin: { top: '15mm', bottom: '15mm', left: '15mm', right: '15mm' },
    })
    console.log('agreement, checkpoints, IDB, save, reload & print ok')
    for (const [width, height] of [
      [320, 740],
      [390, 835],
      [760, 930],
      [820, 960],
      [1130, 790],
    ]) {
      await p.setViewportSize({ width, height })
      await p.waitForTimeout(170)
      for (const i of [1, 2, 0]) {
        await p.locator('nav button').nth(i).click()
        await p.waitForTimeout(90)
        assert.ok(
          await p.evaluate(() => document.body.scrollWidth <= innerWidth + 1),
          'scroll ' + width + ' page ' + i,
        )
        if (width === 390 && i === 1) await snap('barber390')
      }
    }
    await p.locator('nav button').nth(2).click()
    await click('Delete My summer cut')
    await click('Delete cut')
    await p.getByText('Keep the cuts you like').waitFor()
    console.log('responsive all widths and delete ok. Issues:', issues)
    assert.equal(issues.length, 0)
  } catch (e) {
    console.log(issues)
    console.log((await p.locator('body').innerText()).slice(-800))
    await snap('e2e-fail').catch(() => {})
    throw e
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
