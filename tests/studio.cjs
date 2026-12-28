const { chromium } = require('playwright-core'),
  fs = require('fs'),
  assert = require('node:assert/strict'),
  path = require('path')
const site = process.env.CUTSYNC_ORIGIN || 'http://127.0.0.1:4811'
;(async () => {
  // A deterministic test camera works even on Windows hosts where the fake
  // clock feed immediately disconnects. No access to a physical camera.
  fs.mkdirSync('test-results', { recursive: true })
  const camera = path.resolve('test-results', 'camera.y4m')
  const frame = Buffer.concat([Buffer.from('FRAME\n'), Buffer.alloc((640 * 480 * 3) / 2, 128)])
  fs.writeFileSync(
    camera,
    Buffer.concat([Buffer.from('YUV4MPEG2 W640 H480 F15:1 Ip A1:1 C420jpeg\n'), frame, frame, frame]),
  )
  const browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: [
      '--disable-background-networking',
      '--disable-dev-shm-usage',
      '--use-fake-ui-for-media-stream',
      '--use-fake-device-for-media-stream',
      '--use-file-for-fake-video-capture=' + camera,
    ],
  })
  const p = await browser.newPage({ viewport: { width: 1300, height: 830 } }),
    issues = []
  p.setDefaultTimeout(20000)
  const button = (name, loc = p) => loc.getByRole('button', { name, exact: true })
  const click = (name, loc = p) => button(name, loc).click()
  const openSaved = () => p.getByRole('button', { name: /^Saved cuts\b/ }).click()
  const dialog = p.locator('dialog'),
    byText = (t) => p.getByText(t, { exact: true }),
    form = path.resolve('public/styles')
  const upload = async (name) => {
    await p.locator('dialog input[type=file]').setInputFiles(path.join(form, name + '.png'))
    await p.waitForFunction(() => !document.querySelector('dialog') && !document.querySelector('.busy'))
  }
  const uploadPortrait = async (file) => {
    const chooser = p.waitForEvent('filechooser')
    await click('Upload photo')
    await (await chooser).setFiles(file)
  }
  let transfers = 0
  p.on('request', (req) => {
    if (new URL(req.url()).pathname === '/api/transfer') transfers++
  })
  async function expectLocked(...steps) {
    for (const step of steps) assert.ok(await button(step).isDisabled(), step + ' should be locked')
  }
  p.on('pageerror', (e) => issues.push(e.message))
  p.on('response', (res) => {
    if (res.status() >= 400) issues.push(res.url() + ' ' + res.status())
  })
  p.on('console', (m) => {
    if (m.type() === 'error') console.log('console', m.text())
  })
  async function snap(key) {
    await p.screenshot({ path: 'test-results/' + key + '.png', fullPage: true })
  }
  try {
    await p.goto(site + '/')
    await button('Take a photo').waitFor()
    await expectLocked('Style', 'Preview', 'Barber plan')
    assert.equal(await p.locator('video, .compare, .planLines').count(), 0)
    await snap('photo')
    await click('Settings')
    await byText('Photo engine ready').waitFor()
    await click('Close')
    await uploadPortrait({ name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('broken') })
    await p.getByRole('alert').waitFor()
    await expectLocked('Style', 'Preview', 'Barber plan')
    await uploadPortrait(path.join(form, 'model.png'))
    await button('Enter manually').waitFor()
    await p.goBack()
    await button('Upload photo').waitFor()
    await expectLocked('Style', 'Preview', 'Barber plan')
    await click('Use sample')
    await button('Find my style').waitFor()
    await expectLocked('Preview', 'Barber plan')
    assert.equal(await p.locator('.compare').count(), 0)
    await snap('style')
    await click('Long')
    assert.equal(await button('Textured crop').isVisible(), false)
    await click('Wolf cut')
    await p.locator('img.after[src="/previews/wolf.png"]').waitFor()
    await p.goBack()
    await button('Find my style').waitFor()
    await p.goForward()
    await p.locator('img.after[src="/previews/wolf.png"]').waitFor()
    await click('Change style')
    await click('All')
    await click('Textured crop')
    await p.locator('img.after[src="/previews/crop.png"]').waitFor()
    const split = p.locator('.splitter')
    await split.press('ArrowRight')
    assert.equal(await split.getAttribute('aria-valuenow'), '51')
    await click('Full screen')
    await click('Close')
    await snap('preview')
    await click('Change photo')
    await click('Take a photo')
    await p.getByRole('button', { name: 'Capture' }).waitFor()
    await p.waitForFunction(() => document.querySelector('video')?.readyState > 1)
    await p.locator('video').evaluate((el) => {
      window.cameraTrack = el.srcObject.getVideoTracks()[0]
    })
    await click('Close', dialog)
    await p.waitForFunction(() => window.cameraTrack.readyState === 'ended')
    await click('Take a photo')
    await p.waitForFunction(() => document.querySelector('video')?.readyState > 1)
    await p.locator('video').evaluate((el) => {
      window.cameraTrack = el.srcObject.getVideoTracks()[0]
    })
    await click('Capture', dialog)
    await p.waitForFunction(() => window.cameraTrack.readyState === 'ended')
    // Simulate the local face validator rejecting a blank frame.
    await p.route('**/api/analyze', (route) => route.fulfill({ json: { error: 'No face in view.' } }), {
      times: 1,
    })
    await click('Enter manually')
    await p.getByText(/No face in view/).waitFor()
    await click('Cancel')
    await click('Preview')
    await p.locator('img.after[src="/previews/crop.png"]').waitFor()
    await click('Change photo')
    await uploadPortrait(path.join(form, 'ivy.png'))
    await click('Enter manually')
    await button('Find my style').waitFor()
    await expectLocked('Preview', 'Barber plan')
    assert.equal(transfers, 0, 'The photo should not be fitted until the user chooses a style')
    await p.locator('[name=hair-length]').selectOption('medium')
    await p.locator('[name=hair-texture]').selectOption('straight')
    await p.locator('[name=hair-density]').selectOption('full')
    await click('Textured crop')
    await p.locator('img.after[src^="data:"]').waitFor()
    assert.equal(transfers, 1)
    await click('Change style')
    await click('Preview')
    await p.locator('img.after[src^="data:"]').waitFor()
    assert.equal(transfers, 1, 'Returning to a valid preview should reuse it')
    console.log(
      'Photo-first flow, invalid input, sample, camera cleanup, replacement and backtracking OK',
    )
    await click('Change style')
    await p.getByRole('button', { name: /^Add a reference\b/ }).click()
    await p.locator('dialog input[type=file]').setInputFiles(path.join(form, 'quiff.png'))
    await click('Try on this cut')
    await dialog.waitFor({ state: 'detached' })
    await p.locator('img.after[src^="data:"]').waitFor()
    assert.equal(await p.locator('.refList button').count(), 1)
    await click('Adjust fit')
    await p.locator('dialog input[type=range]').first().press('ArrowRight')
    await p.locator('dialog input[type=checkbox]').uncheck()
    await click('Apply changes')
    await dialog.waitFor({ state: 'detached' })
    await click('Face protection')
    assert.match(await dialog.innerText(), /0 pixels changed/)
    await click('Close')
    const dl = p.waitForEvent('download')
    await click('Download preview')
    assert.match((await dl).suggestedFilename(), /\.png$/)
    await click('Change style')
    await click('Find my style')
    await click('More volume')
    await click('Suggest a style')
    await dialog.getByText('Modern quiff').waitFor()
    await click('Close')
    await click('Preview')
    console.log('custom reference, fitting, face lock, download, recommendation ok')
    await click('Create barber plan')
    assert.match(await p.locator('.barberVisual').innerText(), /Closest outline.*Modern quiff/)
    await click('Edit plan')
    await click('Low taper')
    await click('Keep length', dialog.locator('.editField').first())
    await p.locator('dialog textarea').fill('No razor please.')
    await click('Update plan')
    // The barber's part begins in the chair, and is stored from there on.
    assert.equal(await p.locator('.chairBtns').count(), 0)
    await click('I’m at the salon')
    await p.locator('.chairBtns .talk').click()
    await click('Neeche se zero kar dete hain')
    await click('Review')
    await dialog.locator('.error').first().waitFor()
    await snap('conflict')
    await click('Keep plan')
    await p.locator('.chairBtns .talk').click()
    await click('Round the neckline')
    await click('Review')
    await click('Accept change')
    assert.match(await p.locator('.planLines').innerText(), /लाइन गोल/)
    await p.locator('.planLine[data-tag="neck"]').click()
    assert.match(await p.locator('.planLines').innerText(), /bottom line curved/)
    await p.locator('select').last().selectOption('kn-IN')
    assert.match(await p.locator('.planLines').innerText(), /[\u0c80-\u0cff]/)
    await p.locator('select').last().selectOption('ta-IN')
    assert.match(await p.locator('.planLines').innerText(), /[\u0b80-\u0bff]/)
    console.log('barber discussion, conflict & accepted change, languages ok')
    await click('More')
    await click('Add a side or back photo')
    await upload('part')
    await p.locator('.chairBtns .ok').click()
    await dialog.locator('.agreeBtns button').first().click()
    assert.equal(await p.locator('.checkPanel').count(), 0, 'Both have to agree')
    await dialog.locator('.agreeBtns button').last().click()
    await p.locator('.chairBtns .ok').click()
    // A phone may drop the page while it waits. The haircut carries on.
    await p.waitForFunction(async () => {
      const db = await new Promise((done) => {
        const open = indexedDB.open('cutsync-v1')
        open.onsuccess = () => done(open.result)
      })
      const all = db.transaction('looks').objectStore('looks').getAll()
      await new Promise((done) => (all.onsuccess = done))
      db.close()
      return all.result.some((cut) => cut.step === 2)
    })
    await p.reload()
    await p.locator('.visitTicket').click()
    await p.locator('.stops li:nth-child(2)[aria-current]').waitFor()
    await p.locator('.chairBtns .ok').click()
    await p.locator('.chairBtns .ok').click()
    await click('Final photo')
    await upload('quiff')
    await p.locator('.checkPanel').getByText('Save cut').click()
    await p.locator('dialog input').fill('My summer cut')
    await click('Update cut', dialog)
    await dialog.waitFor({ state: 'detached' })
    await p.reload()
    await openSaved()
    await byText('My summer cut').waitFor()
    await p.locator('.savedPic').click()
    await p.locator('img.after[src^="data:"]').waitFor()
    await openSaved()
    await click('Open barber plan')
    await p.getByText(/All three checks completed/).waitFor()
    await click('More')
    await click('Monty’s cut map')
    await click('Show Neckline', dialog)
    assert.match(await dialog.locator('.mapDetail').innerText(), /corners curve softly/)
    assert.match(await dialog.locator('[lang="en-IN"]').innerText(), /bottom line curved/)
    await click('Done', dialog)
    await dialog.waitFor({ state: 'detached' })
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
      for (const action of [
        'Back to preview',
        'Change style',
        'Photo',
        'Saved cuts',
        'Open barber plan',
      ]) {
        if (action === 'Saved cuts') await openSaved()
        else {
          if (action === 'Back to preview') await click('More')
          await click(action)
        }
        await p.waitForTimeout(90)
        assert.ok(
          await p.evaluate(() => document.body.scrollWidth <= innerWidth + 1),
          'scroll ' + width + ' after ' + action,
        )
        if (width === 390 && action === 'Open barber plan') await snap('barber390')
      }
    }
    await openSaved()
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
    fs.rmSync(camera, { force: true })
  }
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
