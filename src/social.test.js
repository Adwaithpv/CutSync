import test from 'node:test'
import assert from 'node:assert/strict'
import { parseSocial, sharedText, referenceName, timeLabel } from './social.js'
test('canonical links work from shared Pin and Reel text', () => {
  assert.equal(
    parseSocial(sharedText('Check this out! https://pin.it/abc_345?utm_campaign=test 📌')).url,
    'https://pin.it/abc_345',
  )
  assert.equal(
    parseSocial('https://in.pinterest.com/pin/classic-ivy--52458597532824/sent/?key=private#123').url,
    'https://www.pinterest.com/pin/52458597532824/',
  )
  assert.equal(parseSocial('https://uk.pinterest.com/pin/123456789/').platform, 'Pinterest')
  assert.equal(
    parseSocial('https://www.instagram.com/barber/reel/ABcd_987-/?igsh=abc').url,
    'https://www.instagram.com/reel/ABcd_987-/',
  )
  assert.equal(parseSocial('instagram.com/reels/ABC123/').url, 'https://www.instagram.com/reel/ABC123/')
  assert.equal(referenceName(parseSocial('https://instagram.com/p/abc123/')), 'Instagram post')
  assert.equal(timeLabel(65.28), '1:05.3')
})
test('never request an arbitrary web page, credentials, a board or profile', () => {
  for (const value of [
    'http://127.0.0.1/',
    'https://www.pinterest.com.evil.com/pin/1234/',
    'https://www.instagram.com:9443/reel/abcdef/',
    'https://www.instagram.com/user/',
    'https://pinterest.com/boards/favs/',
    'https://notreal@pin.it/1234567',
    'https://www.instagram.com@good.example/reel/abcd',
    'javascript:alert(1)',
    'hello',
    '',
    'https://pin.it/',
    'file:///tmp/a.png',
    'https://pin.it/#test',
  ])
    assert.throws(() => parseSocial(value))
})
