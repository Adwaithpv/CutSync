import { test } from 'node:test'
import assert from 'node:assert/strict'
import { detectConflict, localConsult, localChecks, localLines } from './plan.js'

const plan = Object.freeze({
  top: 'keep',
  sides: 'low',
  skin: false,
  fringe: 'keep',
  neck: 'natural',
  note: 'Keep this entered text separate.',
})

test('each combination gives five translated lines and three questions, without free text', () => {
  for (const [lang, script] of [
    ['en-IN', /[a-z]/],
    ['hi-IN', /[ऀ-ॿ]/],
    ['kn-IN', /[ಀ-೿]/],
    ['ta-IN', /[஀-௿]/],
    ['gu-IN', /[઀-૿]/],
    ['pa-IN', /[਀-੿]/],
    ['or-IN', /[଀-୿]/],
  ]) {
    const questions = localChecks(lang)
    assert.equal(questions.length, 3)
    assert.ok(questions.every((q) => script.test(q) && q.endsWith('?')))
    for (const top of ['keep', 'trim', 'short']) {
      for (const sides of ['natural', 'low', 'mid', 'high']) {
        for (const skin of [true, false]) {
          for (const fringe of ['keep', 'trim', 'off']) {
            for (const neck of ['natural', 'round', 'square']) {
              const lines = localLines({ ...plan, top, sides, skin, fringe, neck }, lang)
              assert.equal(lines.length, 5)
              assert.ok(lines.every((line) => script.test(line) && !line.includes(plan.note)))
            }
          }
        }
      }
    }
  }
  assert.deepEqual(localLines(plan, 'te-IN'), localLines(plan, 'en-IN'))
  assert.deepEqual(localLines(plan, '__proto__'), localLines(plan, 'en-IN'))
  assert.equal(typeof localLines({ top: 'constructor' }, 'hi-IN')[0], 'string')
  assert.deepEqual(localChecks('TA_in'), localChecks('ta-IN'))
  const list = localChecks('en')
  list.pop()
  assert.equal(localChecks('en').length, 3)
})

test('a zero proposal is flagged, never silently applied', () => {
  for (const phrase of [
    'Neeche se zero kar dete hain, achha lagega.',
    'साइड से ज़ीरो कर दूँ?',
    'Can I go down to a zero guard?',
    'Can I use a number 0?',
    'स्किन फ़ेड कर दूँ?',
    'Can we go for a skin fade?',
    'ஜீரோ போடலாமா?',
    'ಜೀರೋ ಮಾಡೋಣವಾ?',
    'ઝીરો મશીન લગાવું?',
    'ਜ਼ੀਰੋ ਮਸ਼ੀਨ ਦੇ ਨਾਲ ਕਰਾਂ?',
    'ଜିରୋ ମେସିନ ଲଗାଇବି?',
  ]) {
    const result = localConsult(phrase, plan, 'barber')
    assert.deepEqual(result.changes, { skin: true }, phrase)
    assert.equal(result.conflict, true)
    assert.ok(result.summary.includes('Barber'))
    assert.ok(result.reason.includes('scalp'))
    assert.equal(result.prism, false)
  }
})

test('negatives don’t enable a skin fade', () => {
  for (const phrase of [
    "I don't want a skin fade",
    'Never use zero',
    'Please avoid the razor',
    'Zero mat lagana',
    'ज़ीरो नहीं लगाना',
    'जीरो मत लगाना',
    'No skin fade or zero',
    'ಸೈಡ್ ಜೀರೋ ಬೇಡ',
    'ஜீரோ வேண்டாம்',
    'ઝીરો ન કરશો',
    'ઝીરો નહીં',
    'ਜ਼ੀਰੋ ਨਾ ਲਗਾਓ',
    'ਉਸਤਰਾ ਨਹੀਂ',
    'ଜିରୋ କରନ୍ତୁ ନାହିଁ',
    'ଚମଡ଼ା ଦେଖାଯିବା ଉଚିତ ନୁହେଁ',
    'Skin dikhni nahi chahiye',
  ]) {
    const result = localConsult(phrase, { ...plan, skin: true })
    assert.deepEqual(result.changes, { skin: false }, phrase)
    assert.equal(result.conflict, false)
  }
})

test('a conflicting proposal may affect multiple regions', () => {
  const result = localConsult('I suggest a high skin fade and a light trim on top.', plan, 'barber')
  assert.deepEqual(result.changes, { top: 'trim', sides: 'high', skin: true })
  assert.ok(
    result.reason.includes('higher') && result.reason.includes('top') && result.reason.includes('scalp'),
  )
  assert.ok(detectConflict(plan, { fringe: 'off' }))
  assert.ok(detectConflict({ ...plan, top: 'trim' }, { top: 'short' }))
  assert.ok(detectConflict({ ...plan, sides: 'natural' }, { sides: 'low' }))
  assert.equal(detectConflict({ ...plan, sides: 'high' }, { sides: 'low', neck: 'round' }), '')
})

test('applies clause-specific negation and returns differences only', () => {
  const want = { ...plan, top: 'trim', skin: true }
  assert.deepEqual(localConsult('Low taper, no skin fade', want).changes, { skin: false })
  assert.deepEqual(localConsult('Keep the top long and round off the neckline.', want).changes, {
    top: 'keep',
    neck: 'round',
  })
  assert.deepEqual(localConsult('No fade', want).changes, { skin: false, sides: 'natural' })
  assert.deepEqual(localConsult('Keep my fringe off my forehead', plan).changes, { fringe: 'off' })
  assert.deepEqual(localConsult('Mid taper, square neckline, do not trim the top', want).changes, {
    sides: 'mid',
    neck: 'square',
    top: 'keep',
  })
  assert.deepEqual(localConsult('Shorten the top', plan).changes, { top: 'short' })
  assert.deepEqual(localConsult('Just trim the front', plan).changes, { fringe: 'trim' })
  assert.deepEqual(localConsult('Zero mat karna aur upar se thoda sa trim kar do', plan).changes, {
    top: 'trim',
  })
  assert.deepEqual(localConsult('ऊपर थोड़ा ट्रिम कर देना, साइड में ज़ीरो मत लगाना।', plan).changes, {
    top: 'trim',
  })
  assert.deepEqual(localConsult('ಮೇಲಿನ ಕೂದಲನ್ನು ಸ್ವಲ್ಪ ಟ್ರಿಮ್ ಮಾಡಿ', plan).changes, { top: 'trim' })
  assert.deepEqual(localConsult('மேலே டிரிம் செய்யுங்கள்', plan).changes, { top: 'trim' })
  const same = localConsult('Low fade', plan)
  assert.deepEqual(same.changes, {})
  assert.equal(same.question, '')
})

test('clarifies ambiguity, dimensions and unsupported requests instead of guessing', () => {
  for (const text of [
    'Low or high fade?',
    'two inches on top',
    'leave 2 cm at the front',
    'Use a 0.5 guard',
    'Take off one inch',
    'Use #2 on the sides',
    '२ इंच ऊपर से',
    'Trim it a bit',
    'Zero on the beard only',
    'My skin is sensitive',
    'High fade, low fade',
    'Skin fade, no skin fade',
    'ゼロ',
    '',
    null,
  ]) {
    const result = localConsult(text, plan)
    assert.deepEqual(result.changes, {}, text)
    assert.ok(result.question.endsWith('?'), text)
    assert.equal(result.conflict, false)
  }
})
