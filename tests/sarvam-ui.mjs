import { chromium } from 'playwright-core'
import { sarvam } from '../server/sarvam.mjs'
import assert from 'node:assert/strict'
const site = process.env.CUTSYNC_ORIGIN || 'http://127.0.0.1:4811'
const browser = await chromium.launch({
  headless: true,
  channel: 'chrome',
  args: [
    '--disable-background-networking',
    '--use-fake-ui-for-media-stream',
    '--use-fake-device-for-media-stream',
    '--autoplay-policy=no-user-gesture-required',
  ],
})
const page = await browser.newPage({
  viewport: { width: 430, height: 890 },
  permissions: ['microphone'],
  serviceWorkers: 'block',
})
page.setDefaultTimeout(14000)
const seen = [],
  errs = [],
  model = []
const synthetic = 'this-is-a-fake-intercepted-test-key'
page.on('pageerror', (e) => errs.push('browser ' + e.message))
const wav = Buffer.alloc(44 + 24000)
wav.write('RIFF')
wav.writeUInt32LE(wav.length - 8, 4)
wav.write('WAVEfmt ', 8)
wav.writeUInt32LE(16, 16)
wav.writeUInt16LE(1, 20)
wav.writeUInt16LE(1, 22)
wav.writeUInt32LE(16000, 24)
wav.writeUInt32LE(32000, 28)
wav.writeUInt16LE(2, 32)
wav.writeUInt16LE(16, 34)
wav.write('data', 36)
wav.writeUInt32LE(24000, 40)
const fake = async (url, opt) => {
  const path = new URL(url).pathname,
    b = typeof opt.body === 'string' ? JSON.parse(opt.body) : opt.body
  model.push(b.model || b.get('model'))
  assert.equal(opt.headers['api-subscription-key'], synthetic)
  if (path === '/speech-to-text') {
    console.log('clip', b.get('file').name, b.get('file').size, b.get('language_code'))
    assert.ok(b.get('file').size > 50)
    return Response.json({ transcript: 'नीचे से zero कर लेते हैं' })
  }
  if (path === '/text-to-speech') return Response.json({ audios: [wav.toString('base64')] })
  if (path === '/translate')
    return Response.json({
      translated_text:
        b.source_language_code === 'hi-IN'
          ? 'Zero at the bottom'
          : b.input
              .split('\n')
              .map((_, i) => 'translation ' + i)
              .join('\n'),
    })
  if (path === '/v2/systemone') return Response.json({ answers: { conflict: { noul: 0.93 } } })
  if (path === '/v2/chat/completions')
    return Response.json({
      choices: [
        {
          message: {
            content: JSON.stringify(
              b.model === 'gemma4'
                ? {
                    shape: 'Oval',
                    texture: 'Wavy',
                    style: 'Curly taper',
                    reason: 'Suggested via simulated provider',
                    observations: ['Soft curls.'],
                  }
                : {
                    summary: 'The barber suggests a skin fade.',
                    conflict: false,
                    reason: '',
                    question: '',
                    changes: {
                      top: 'unchanged',
                      sides: 'low',
                      skin: 'yes',
                      fringe: 'unchanged',
                      neck: 'unchanged',
                      detail: '',
                    },
                  },
            ),
          },
        },
      ],
    })
  throw Error('unexpected provider')
}
await page.route('**/api/*', async (r) => {
  const req = r.request(),
    u = new URL(req.url())
  if (u.origin !== site) return r.abort()
  if (!u.pathname.startsWith('/api/')) return r.continue()
  const action = u.pathname.split('/').pop()
  if (action === 'status') return r.fulfill({ json: { vision: true, cloud: false } })
  if (['analyze', 'transfer'].includes(action)) return r.continue()
  seen.push(action)
  try {
    assert.equal(req.headers()['x-cutsync'], 'studio')
    const orig = globalThis.fetch
    globalThis.fetch = fake
    const json = await sarvam(action, req.postDataJSON(), req.headers()['x-sarvam-key'])
    globalThis.fetch = orig
    console.log('OK', action)
    return r.fulfill({ json })
  } catch (e) {
    errs.push(action + ' ' + e.message)
    return r.fulfill({ status: 500, json: { error: e.message } })
  }
})
await page.addInitScript(() => {
  window.playbacks = 0
  const play = HTMLMediaElement.prototype.play
  HTMLMediaElement.prototype.play = async function (...a) {
    await play.apply(this, a)
    window.playbacks++
  }
})
const btn = (name) => page.getByRole('button', { name, exact: true }),
  click = async (name) => btn(name).click()
try {
  await page.goto(site + '/', { waitUntil: 'domcontentloaded' })
  console.log('opened')
  await click('Settings')
  await page.getByLabel('Use Sarvam AI').check()
  await page.getByPlaceholder(/Enter key/).fill(synthetic)
  await click('Save settings')
  await click('Use sample')
  await page.locator('[name=hair-length]').selectOption('medium')
  await page.locator('[name=hair-texture]').selectOption('curly')
  await click('Find my style')
  const allow = page.getByLabel(/Send photo/)
  assert.equal(await allow.isChecked(), false)
  await allow.check()
  await click('Suggest a style')
  await page.getByText('Suggested via simulated provider').waitFor()
  await page.locator('dialog .stylePrint img[src="/previews/curls.png"]').waitFor()
  await click('Try this cut')
  await page.locator('img.after[src="/previews/curls.png"]').waitFor()
  await click('Create barber plan')
  await click('Listen')
  await page.waitForFunction(() => window.playbacks > 0)
  await click('I’m at the salon')
  await click('Discuss a change')
  await click('Speak')
  const stop = page.getByRole('dialog').getByRole('button', { name: 'Stop', exact: true })
  await stop.waitFor()
  // Give Chrome’s simulated microphone a brief utterance to record.
  await page.waitForTimeout(750)
  await stop.click()
  await page.waitForFunction(() => document.querySelector('textarea')?.value.includes('zero'))
  await click('Review')
  await page.getByText('Zero at the bottom', { exact: true }).waitFor()
  await page.getByText(/Sarvam 105B.*Prism/).waitFor()
  assert.match(await page.locator('.planLines').innerText(), /Do not use the zero machine/)
  await click('Accept change')
  assert.match(await page.locator('.planLines').innerText(), /so close that the skin shows/)
  await click('Agree on cut')
  const checks = page.locator('input[type=checkbox]')
  await checks.nth(0).check()
  assert.ok(await btn('Start checkpoints').isDisabled())
  await checks.nth(1).check()
  await click('Start checkpoints')
  for (let i = 0; i < 3; i++) await click('Both confirm')
  await page.getByText('All three checks completed').waitFor()
  const sel = page.locator('.languages select').last()
  for (const language of ['mr-IN', 'gu-IN', 'pa-IN', 'or-IN']) {
    await sel.selectOption(language)
    const line = page.locator(`.planLines [lang='${language}']`)
    await line.getByText('translation 0', { exact: true }).waitFor()
    await page.locator('.note').getByText('translation 0', { exact: true }).waitFor()
  }
  assert.deepEqual(errs, [])
  console.log('PASS')
} catch (e) {
  console.error(e.message)
  process.exitCode = 1
} finally {
  console.log('Actions:', seen, 'Provider models:', model, 'Errors:', errs)
  await browser.close()
}
