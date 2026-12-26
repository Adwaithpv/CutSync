import test from 'node:test'
import assert from 'node:assert/strict'
import { demoHair, eligibleStyles } from './hair.js'
import { readScan, reviewScan, reviewTip } from './scan.js'

function result(hair = {}, conf = {}) {
  return {
    hair: { ...demoHair, ...hair },
    confidence: { length: 'high', sides: 'high', texture: 'medium', density: 'medium', ...conf },
  }
}

test('local estimates are enough to review a cut and never retain scan photos', () => {
  const scan = readScan({
    ...result(),
    source: 'front-photo',
    side: 'side-photo',
    crown: 'top-photo',
    notes: ['specifics'],
  })
  const profile = reviewScan(scan)
  assert.deepEqual(profile.hair, demoHair)
  assert.equal(profile.scan.method, 'Local')
  assert.deepEqual(profile.manual, [])
  assert.doesNotMatch(JSON.stringify(profile), /photo|specifics/)
  assert.match(reviewTip(profile.hair), /2 cuts/)
  assert.throws(() => readScan({ hair: {} }), /incomplete/)
})

test('inconclusive data and unsupported values stay open for review', () => {
  const scan = readScan(result({ sides: 'other', density: 'high' }, { length: 'low', texture: 'low' }))
  assert.ok(Object.values(scan.hair).every((value) => value === 'unknown'))
  assert.ok(Object.values(scan.confidence).every((value) => value === 'low'))
  assert.deepEqual(eligibleStyles(scan.hair), [])
  assert.match(reviewTip(scan.hair), /top length/)
})

test('a second opinion may fill a gap but cannot invent length or coverage', () => {
  const scan = readScan(
    result({ density: 'light', texture: 'unknown' }),
    result({ length: 'long', sides: 'overEar', texture: 'wavy', density: 'full' }),
  )
  assert.deepEqual(scan.hair, { ...demoHair, density: 'light', texture: 'wavy' })
  assert.equal(scan.confidence.texture, 'medium')
  assert.equal(scan.method, 'Local + Sarvam')
  assert.deepEqual(scan.conflicts, ['length', 'sides', 'density'])
  assert.ok(!eligibleStyles(scan.hair).some((s) => s.id === 'curtains'))
  assert.match(reviewTip(scan.hair), /coverage/)
})

test('use the more conservative length in either order, and ask about conflicting texture', () => {
  const scan = readScan(
    result({ length: 'long', sides: 'full', texture: 'curly', density: 'full' }),
    result(),
  )
  assert.deepEqual(scan.hair, { ...demoHair, texture: 'unknown' })
  assert.equal(scan.confidence.texture, 'low')
  assert.match(reviewTip(scan.hair), /dries naturally/)
  const ignored = readScan(
    result(),
    result({ density: 'light', texture: 'coily' }, { density: 'low', texture: 'low' }),
  )
  assert.deepEqual(ignored.hair, demoHair)
})

test('a buzz has no reliable texture reading and weak buzz evidence still blocks long cuts', () => {
  const suspect = readScan(result({ length: 'buzz' }, { length: 'low' }), result({ length: 'long' }))
  assert.equal(suspect.hair.length, 'unknown')
  assert.equal(suspect.hair.texture, 'unknown')
  assert.deepEqual(eligibleStyles(suspect.hair), [])
  const buzz = readScan(result({ length: 'buzz' }), result({ length: 'long' }))
  assert.equal(buzz.hair.texture, 'unknown')
  assert.deepEqual(
    eligibleStyles(buzz.hair).map((s) => s.id),
    ['buzz'],
  )
  assert.match(reviewTip(buzz.hair), /tidy-up/)
})

test('manual edits win without overwriting the photo estimates or keeping unrelated data', () => {
  const scan = readScan(result())
  const corrected = reviewScan(scan, { texture: 'wavy', length: 'long', crown: 'private data' })
  assert.equal(corrected.hair.length, 'long')
  assert.equal(corrected.hair.texture, 'wavy')
  assert.equal(corrected.scan.confidence.texture, 'manual')
  assert.deepEqual(corrected.manual, ['length', 'texture'])
  assert.doesNotMatch(JSON.stringify(corrected), /private data/)
  assert.deepEqual(reviewScan(scan).hair, demoHair)
  assert.equal(scan.confidence.texture, 'medium')
})
