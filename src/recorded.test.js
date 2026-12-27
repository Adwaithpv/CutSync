import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { styles } from './data.js'
import { demoHair, guidance, hairProfile } from './hair.js'
import { noteText } from './hairNotes.js'
import { localLines } from './plan.js'
import { pieces } from './recorded.js'
import { fixedLines } from '../studio/voices.mjs'

const folder = 'public/voices/'
const pack = JSON.parse(readFileSync(folder + 'index.json', 'utf8'))

test('every fixed line has a recording in every built-in language', () => {
  for (const language of ['en-IN', 'hi-IN', 'kn-IN', 'ta-IN'])
    for (const line of fixedLines(language)) {
      const [file, ...more] = pieces(line, language, pack) || []
      assert.ok(file, 'Run node studio/voices.mjs. Missing in ' + language + ': ' + line)
      assert.equal(more.length, 0)
      assert.ok(existsSync(folder + file), file)
    }
})

test('a whole plan with its notes is read line by line', () => {
  const plan = guidance(hairProfile(demoHair), styles[0]).plan
  const text = [...localLines(plan, 'kn-IN'), noteText(['grow', 'light'], 'kn-IN')].join(' ')
  assert.equal(pieces(text, 'kn-IN', pack).length, 7)
  assert.equal(pieces(text + ' Something new.', 'kn-IN', pack), null)
  assert.equal(pieces('', 'kn-IN', pack), null)
  assert.equal(pieces('Hello', 'mr-IN', pack), null)
})

test('the sample talk fits the sample plan, and no recording is left over', () => {
  const { talk } = pack
  const style = styles.find((s) => s.id === talk.style)
  assert.deepEqual(guidance(hairProfile(demoHair), style).plan, talk.plan)
  assert.deepEqual(talk.turns[0].answer.changes, { skin: true })
  assert.deepEqual(talk.turns[1].answer.changes, { sides: 'low' })
  const all = JSON.stringify(pack)
  for (const name of readdirSync(folder)) if (name !== 'index.json') assert.ok(all.includes(name), name)
  for (const t of talk.turns)
    for (const f of [t.voice, t.translation.voice]) assert.ok(existsSync(folder + f))
})
