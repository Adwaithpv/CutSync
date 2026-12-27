import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { useQuietRadio } from './radioFocus'
import { request } from './data'
import { openClip, pieces, usePack } from './recorded'

// Measure the returned speech in 20 ms windows. The media element remains the
// playback clock, so waiting for audio, pausing and background tabs can't drift.
const fps = 50
let decoder
function wavBytes(audio) {
  if (!audio?.startsWith('data:audio/wav;base64,')) throw Error()
  const data = atob(audio.slice(audio.indexOf(',') + 1))
  const bytes = new Uint8Array(data.length)
  for (let i = 0; i < data.length; i++) bytes[i] = data.charCodeAt(i)
  return bytes.buffer
}
async function prepareClip({ audio, blob }) {
  try {
    decoder ??= new OfflineAudioContext(1, 1, 24000)
    const decoded = await decoder.decodeAudioData(blob ? await blob.arrayBuffer() : wavBytes(audio))
    const samples = decoded.getChannelData(0)
    const width = decoded.sampleRate / fps
    const levels = new Float32Array(Math.ceil(samples.length / width))
    let peak = 0
    for (let frame = 0; frame < levels.length; frame++) {
      const start = frame * width
      const end = Math.min(start + width, samples.length)
      let sum = 0
      for (let j = start; j < end; j++) sum += samples[j] * samples[j]
      const rms = Math.sqrt(sum / (end - start))
      levels[frame] = rms
      peak = Math.max(peak, rms)
    }
    // Preserve consonants and quiet syllables without animating the noise floor.
    const range = Math.max(0.025, peak * 0.78)
    for (let j = 0; j < levels.length; j++) {
      levels[j] = Math.min(1, Math.pow(Math.max(0, levels[j] - 0.003) / range, 0.64))
    }
    return { audio, levels }
  } catch {
    throw Error('Couldn’t decode the Sarvam recording. Try playing it again.')
  }
}

function localVoice(synth, lang) {
  const voices = synth.getVoices().filter((v) => v.localService)
  const code = (v) => v.lang.replace('_', '-').toLowerCase()
  return (
    voices.find((v) => code(v) === lang.toLowerCase()) ||
    voices.find((v) => code(v).split('-')[0] === lang.toLowerCase().split('-')[0])
  )
}

// Some browsers initially return an empty list until the OS voices are loaded.
function waitForVoices(synth, run) {
  return new Promise((resolve) => {
    function ready() {
      synth.removeEventListener('voiceschanged', ready)
      clearTimeout(run.timeout)
      run.cancelWait = null
      resolve()
    }
    run.cancelWait = ready
    run.timeout = setTimeout(ready, 900)
    synth.addEventListener('voiceschanged', ready)
  })
}

function release(run) {
  if (!run) return
  run.cancelWait?.()
  clearTimeout(run.timeout)
  cancelAnimationFrame(run.frame)
  if (run.audio) {
    run.audio.onended = run.audio.onplaying = run.audio.onerror = run.audio.onpause = null
    run.audio.pause()
  }
  if (run.queued) {
    run.utterance.onstart = run.utterance.onend = run.utterance.onerror = null
    run.synth.cancel()
    // A cancelled, paused utterance can otherwise leave the whole engine paused.
    if (run.synth.paused) run.synth.resume()
  }
}

export function useMontySpeech({ lines, language, config, onIndex }) {
  const [status, setStatus] = useState('idle')
  useQuietRadio(status === 'loading' || status === 'playing' || status === 'paused')
  const [index, setIndex] = useState(0)
  const [error, setError] = useState('')
  const level = useRef(0)
  const active = useRef(null)
  const cache = useRef(new Map())
  const inputs = useRef(null)
  const player = useRef(null)
  const pack = usePack()
  const recorded = (text, lang = language) => !config.enabled && pieces(text, lang, pack)
  const signature = JSON.stringify(lines)

  useLayoutEffect(() => {
    inputs.current = { lines, language, config, onIndex, recorded }
  })

  const cancel = useCallback(() => {
    const previous = active.current
    active.current = null
    level.current = 0
    release(previous)
  }, [])

  const stop = useCallback(() => {
    cancel()
    setStatus('idle')
    setError('')
  }, [cancel])

  useLayoutEffect(() => {
    setIndex(0)
    setStatus('idle')
    setError('')
    if (!config.enabled) window.speechSynthesis?.getVoices()
    return () => {
      cancel()
      cache.current.clear()
    }
  }, [signature, language, config.enabled, config.key, cancel])

  const play = useCallback(
    (start = 0, single = false) => {
      stop()
      const { lines, language, config, recorded } = inputs.current
      // Phones allow later lines to play on the element that the tap started.
      player.current ??= new Audio()
      if (!Number.isInteger(start) || start < 0 || start >= lines.length) {
        setError('Choose an instruction to play.')
        return
      }
      const last = single ? start : lines.length - 1

      function clip(text) {
        if (!cache.current.has(text)) {
          const files = recorded(text)
          const pending = (
            files ? openClip(files) : request('speak', { text, lang: language }, config.key)
          ).then(prepareClip)
          // A speculative fetch can reject before we reach that line. Surface the
          // error when it becomes current, without issuing a second request.
          pending.catch(() => {})
          cache.current.set(text, pending)
        }
        return cache.current.get(text)
      }

      async function speak(i) {
        const run = { paused: false, playing: false }
        active.current = run
        const current = () => active.current === run
        const text = lines[i]
        setIndex(i)
        setStatus('loading')
        inputs.current.onIndex?.(i)
        function fail(reason) {
          if (!current()) return
          cache.current.delete(text)
          cancel()
          setStatus('idle')
          setError(reason)
        }
        function finish() {
          if (!current()) return
          if (run.paused) {
            run.start = finish
            return
          }
          cancel()
          if (i < last) speak(i + 1)
          else setStatus('ended')
        }
        function playing() {
          if (!current() || run.paused || run.playing) return
          clearTimeout(run.timeout)
          run.playing = true
          setStatus('playing')
          const next = i < last && lines[i + 1]?.trim()
          if (next && (config.enabled || recorded(lines[i + 1]))) clip(lines[i + 1])
          function meter(now) {
            if (!current() || !run.playing) return
            // Browser-native speech doesn't expose PCM. Its facial motion is
            // procedural, gated by actual speech start, pause, end and error.
            const target = run.audio
              ? run.levels[Math.floor(run.audio.currentTime * fps)] || 0
              : 0.5 + 0.31 * Math.sin(now * 0.039) + 0.19 * Math.sin(now * 0.065)
            level.current += (target - level.current) * (target > level.current ? 0.65 : 0.4)
            run.frame = requestAnimationFrame(meter)
          }
          run.frame = requestAnimationFrame(meter)
        }

        if (!text?.trim()) return fail('This instruction has no text to read.')
        try {
          // A recording that can't be fetched leaves the device's own voice.
          const prepared = config.enabled
            ? await clip(text)
            : recorded(text) && (await clip(text).catch(() => null))
          if (!current()) return
          if (prepared) {
            const audio = player.current
            audio.src = prepared.audio
            run.audio = audio
            run.levels = prepared.levels
            audio.onended = finish
            audio.onplaying = playing
            audio.onerror = () => fail('Unable to play the recording. Try again.')
            audio.onpause = () => {
              if (current() && audio.paused && !audio.ended && run.playing) pause()
            }
            run.start = async () => {
              const attempt = ++run.attempt
              try {
                await audio.play()
                if (attempt === run.attempt) playing()
              } catch (e) {
                if (!current() || run.paused || attempt !== run.attempt) return
                if (e.name === 'NotAllowedError') {
                  pause()
                  setError('The browser blocked playback. Tap Resume to hear Monty.')
                } else fail('Unable to play the recording. Try again.')
              }
            }
            run.attempt = 0
            if (!run.paused) run.start()
          } else {
            const synth = window.speechSynthesis
            if (synth?.addEventListener && !synth.getVoices().length) {
              await waitForVoices(synth, run)
              if (!current()) return
            }
            const voice = synth && localVoice(synth, language)
            if (!voice)
              return fail('No local voice for this language. Connect Sarvam in Settings to hear Monty.')
            const utterance = new SpeechSynthesisUtterance(text)
            utterance.lang = language
            utterance.voice = voice
            utterance.rate = 0.94
            run.utterance = utterance
            run.synth = synth
            utterance.onstart = () => {
              run.started = true
              playing()
            }
            utterance.onend = finish
            utterance.onerror = () =>
              fail('Local playback failed. Connect Sarvam or try another language.')
            run.start = () => {
              if (run.started) {
                synth.resume()
                playing()
                return
              }
              run.timeout = setTimeout(
                () => fail('The local voice didn’t start. Try connecting Sarvam.'),
                8000,
              )
              if (run.queued) synth.resume()
              else {
                run.queued = true
                synth.speak(utterance)
              }
            }
            if (!run.paused) run.start()
          }
        } catch (e) {
          fail(e.message || 'Couldn’t load speech. Try again.')
        }
      }
      speak(start)
    },
    [cancel, stop],
  )

  function pause() {
    const run = active.current
    if (!run || run.paused) return
    run.paused = true
    run.playing = false
    cancelAnimationFrame(run.frame)
    if (!run.cancelWait) clearTimeout(run.timeout)
    level.current = 0
    run.audio?.pause()
    if (run.queued) run.synth.pause()
    setStatus('paused')
  }

  function resume() {
    const run = active.current
    if (!run?.paused) return
    run.paused = false
    setError('')
    setStatus('loading')
    run.start?.()
  }

  const sarvam = config.enabled || lines.every((line) => recorded(line))
  return { status, index, error, level, sarvam, play, pause, resume, stop }
}

export default useMontySpeech
