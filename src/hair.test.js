import assert from 'node:assert/strict'
import test from 'node:test'
import { styles, customStyle } from './data.js'
import { assess, guidance, hairFields, hairProfile, shortlist } from './hair.js'
import { localHairNote } from './hairNotes.js'

const options = ['Surprise me', 'More volume', 'Keep it long', 'Low upkeep']
const base = { length: 'long', sides: 'overEar', density: 'full', texture: 'wavy' }
const style = (id) => styles.find((s) => s.id === id)
const fit = (id, patch) => assess({ ...base, ...patch }, style(id))
const buzz = { ...base, length: 'buzz', sides: 'close' }

test('preset barber instructions are localised until the user edits them', () => {
  const advice = guidance(buzz, style('curtains'))
  const cut = { advice, plan: advice.plan }
  assert.match(localHairNote(cut, 'hi-IN'), /कान/)
  assert.match(localHairNote(cut, 'kn-IN'), /ಕಿವಿ/)
  assert.match(localHairNote(cut, 'ta-IN'), /காது/)
  assert.match(localHairNote(cut, 'gu-IN'), /કાન/)
  assert.match(localHairNote(cut, 'pa-IN'), /ਕੰਨ/)
  assert.match(localHairNote(cut, 'or-IN'), /କାନ/)
  assert.equal(localHairNote(cut, 'en-IN'), advice.plan.note)
  assert.equal(localHairNote(cut, 'mr-IN'), '')
  assert.equal(localHairNote({ ...cut, plan: { ...cut.plan, note: 'My instructions' } }, 'hi-IN'), '')
})

test('a buzz is a tidy-up at every preference and face shape', () => {
  for (const pref of options)
    for (const shape of ['Oval', 'Round', 'Square', 'Heart', 'Oblong']) {
      assert.deepEqual(
        shortlist(buzz, pref, shape).map((s) => s.id),
        ['buzz'],
      )
      const { original, plan } = guidance(buzz, style('buzz'), pref)
      assert.ok(original)
      assert.equal(plan.top, 'keep')
      assert.equal(plan.fringe, 'keep')
      assert.equal(plan.sides, 'natural')
    }
})
test('length, side coverage, texture and density are independent constraints', () => {
  assert.equal(fit('curtains', {}).ready, true)
  assert.equal(fit('curtains', { length: 'medium' }).label, 'Grow first')
  assert.equal(fit('curtains', { sides: 'close' }).label, 'Grow first')
  assert.equal(fit('curtains', { sides: 'unknown' }).label, 'Check sides')
  assert.equal(fit('wolf', { sides: 'full' }).ready, false)
  assert.equal(fit('curtains', { texture: 'curly' }).ready, false)
  assert.equal(fit('waves', { texture: 'straight' }).ready, false)
  assert.equal(fit('curls', { texture: 'coily' }).ready, true)
  assert.equal(fit('quiff', { density: 'average' }).ready, false)
  assert.equal(fit('quiff', { density: 'unknown' }).ready, false)
  assert.equal(fit('quiff', { length: 'medium' }).ready, true)
  assert.equal(fit('quiff', { length: 'short' }).ready, false)
})
test('volume preserves the front, with no simulated extra fullness on a light hairline', () => {
  assert.equal(shortlist(base, 'More volume')[0].id, 'quiff')
  const short = { ...base, length: 'short' }
  const crew = shortlist(short, 'More volume')[0]
  assert.equal(guidance(short, crew, 'More volume').plan.top, 'keep')
  const light = { ...base, density: 'light' }
  const pick = shortlist(light, 'More volume')[0]
  const { original, plan } = guidance(light, pick, 'More volume')
  assert.ok(original)
  assert.equal(plan.top, 'keep')
  assert.equal(plan.fringe, 'keep')
  assert.match(plan.note, /thinning/)
  const curly = { ...base, texture: 'curly' }
  assert.equal(shortlist(curly, 'More volume')[0].id, 'curls')
  assert.match(guidance(curly, style('curls')).plan.note, /dry/)
})
test('custom photos and catalogue goals preserve length when unavailable or unrecognised', () => {
  for (const s of [style('curtains'), { ...customStyle, closestStyle: 'curtains' }, customStyle]) {
    const { ready, plan } = guidance(buzz, s)
    assert.equal(ready, false)
    assert.equal(plan.top, 'keep')
    assert.equal(plan.fringe, 'keep')
    assert.equal(plan.skin, false)
    assert.equal(plan.sides, 'natural')
  }
  assert.equal(guidance(base, { ...customStyle, closestStyle: 'curtains' }).ready, true)
})
test('incomplete profiles fail closed and all 400 profile combinations respect the shortlist', () => {
  assert.deepEqual(shortlist({}), [])
  assert.equal(hairProfile({ length: ['buzz'] }).length, 'unknown')
  const values = (k) => Object.keys(hairFields[k][1])
  for (const length of values('length'))
    for (const sides of values('sides'))
      for (const texture of values('texture'))
        for (const density of values('density')) {
          const h = { length, sides, texture, density }
          for (const pref of options) {
            const list = shortlist(h, pref, 'Round')
            assert.equal(list.length > 0, length !== 'unknown')
            for (const s of list) {
              const { ready, plan } = guidance(h, s, pref)
              assert.ok(ready)
              if (length === 'buzz') assert.equal(s.id, 'buzz')
              if (density !== 'full') assert.notEqual(s.id, 'quiff')
              if (pref === 'Keep it long') {
                assert.equal(plan.top, 'keep')
                assert.equal(plan.fringe, 'keep')
              }
              if (pref === 'More volume') assert.equal(plan.fringe, 'keep')
            }
          }
        }
})
