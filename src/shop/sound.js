// Small shop sounds, made on the spot so there is nothing to download.
import { watchStudioAudio } from '../radioFocus'

let context,
  out,
  noise,
  quiet = false,
  on = true
try {
  on = localStorage.getItem('cutsync:sounds') !== 'off'
} catch {}

export const soundOn = () => on
export function setSound(value) {
  on = value
  try {
    localStorage.setItem('cutsync:sounds', on ? 'on' : 'off')
  } catch {}
}

function ready() {
  // Browsers only allow sound once somebody has clicked something.
  if (!on || quiet || document.hidden || !navigator.userActivation?.hasBeenActive) return false
  if (!context) {
    const Audio = window.AudioContext || window.webkitAudioContext
    if (!Audio) return false
    context = new Audio()
    out = context.createGain()
    out.gain.value = 0.16
    out.connect(context.destination)
    noise = context.createBuffer(1, context.sampleRate * 0.4, context.sampleRate)
    const data = noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    // Stay out of the way while Monty speaks or somebody records.
    watchStudioAudio((value) => (quiet = value))
  }
  context.resume()
  return true
}
function envelope(at, level, length) {
  const g = context.createGain()
  g.gain.setValueAtTime(0.0001, at)
  g.gain.exponentialRampToValueAtTime(level, at + 0.004)
  g.gain.exponentialRampToValueAtTime(0.0001, at + length)
  g.connect(out)
  return g
}
function tone(frequency, level, length, delay = 0, type = 'sine') {
  const at = context.currentTime + delay,
    o = context.createOscillator()
  o.type = type
  o.frequency.value = frequency
  o.connect(envelope(at, level, length))
  o.start(at)
  o.stop(at + length)
}
function hiss(frequency, level, length, delay = 0) {
  const at = context.currentTime + delay,
    s = context.createBufferSource(),
    f = context.createBiquadFilter()
  s.buffer = noise
  f.type = 'bandpass'
  f.frequency.value = frequency
  f.Q.value = 1.6
  s.connect(f).connect(envelope(at, level, length))
  s.start(at)
  s.stop(at + length)
}
const sounds = {
  tap: () => hiss(1500, 0.35, 0.035),
  pick: () => (tone(520, 0.22, 0.1, 0, 'triangle'), tone(780, 0.18, 0.14, 0.06, 'triangle')),
  snip: () => (hiss(5200, 0.6, 0.05), hiss(3400, 0.7, 0.045, 0.075)),
  chair: () => (hiss(420, 0.5, 0.35), tone(150, 0.3, 0.3)),
  bell: () => (tone(2093, 0.4, 1.3), tone(5274, 0.12, 0.6), tone(3140, 0.14, 0.9)),
  stamp: () => (hiss(260, 1, 0.09), tone(95, 0.8, 0.13)),
}
export function play(name) {
  if (ready()) sounds[name]()
}
