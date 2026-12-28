import test from 'node:test'
import assert from 'node:assert/strict'
import { chairWord, chairWords } from './chair.js'
import { nativeLangs } from './data.js'

test('every button has a word in each language the app knows', () => {
  for (const name of chairWords)
    for (const lang of nativeLangs) {
      const word = chairWord(name, lang)
      assert.equal(word.lang, lang)
      assert.ok(word.text)
      if (lang !== 'en-IN') assert.doesNotMatch(word.text, /[A-Za-z]/)
    }
})

test('other languages fall back to English', () => {
  assert.deepEqual(chairWord('ok', 'te-IN'), { text: 'OK', lang: 'en-IN' })
})
