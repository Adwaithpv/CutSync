import React, { useState, useRef, useEffect } from 'react'
import { Volume2, Square, LoaderCircle } from 'lucide-react'
import { request } from './data'
import { useQuietRadio } from './radioFocus'

export default function Voice({ text, language, cfg, notify }) {
  const [state, set] = useState(''),
    audio = useRef(null),
    utterance = useRef(null),
    id = useRef(0)
  useQuietRadio(Boolean(state))
  const clear = () => {
    id.current++
    if (audio.current) {
      audio.current.pause()
      audio.current = null
    }
    if (utterance.current) {
      utterance.current = null
      window.speechSynthesis?.cancel()
    }
    set('')
  }
  useEffect(() => {
    window.speechSynthesis?.getVoices()
    window.addEventListener('cutsync:dialog', clear)
    return () => {
      window.removeEventListener('cutsync:dialog', clear)
      clear()
    }
  }, [text, language, cfg.enabled])
  async function talk() {
    if (state) return clear()
    const tick = ++id.current
    try {
      if (cfg.enabled) {
        set('loading')
        const res = await request('speak', { text, lang: language }, cfg.key)
        if (id.current !== tick) return
        const a = new Audio(res.audio)
        audio.current = a
        a.onended = () => {
          if (id.current === tick) clear()
        }
        await a.play()
        if (id.current !== tick) {
          a.pause()
          return
        }
        set('playing')
      } else {
        const synth = window.speechSynthesis
        if (!synth)
          throw Error('This browser does not have speech playback. Connect Sarvam in Settings.')
        const v = synth
          .getVoices()
          .find(
            (x) => x.localService && x.lang.replace('_', '-').split('-')[0] === language.split('-')[0],
          )
        if (!v)
          throw Error('No local voice for this language. Connect Sarvam in Settings or read the text.')
        const u = new SpeechSynthesisUtterance(text)
        u.lang = language
        u.voice = v
        u.rate = 0.94
        utterance.current = u
        u.onend = () => {
          if (id.current === tick) {
            utterance.current = null
            set('')
          }
        }
        u.onerror = (e) => {
          if (id.current !== tick) return
          utterance.current = null
          set('')
          if (!['interrupted', 'canceled'].includes(e.error))
            notify('Playback unavailable for this language.')
        }
        set('playing')
        synth.speak(u)
      }
    } catch (e) {
      if (id.current !== tick) return
      clear()
      notify(e.message)
    }
  }
  return (
    <button className="outline small" disabled={!text} onClick={talk}>
      {state === 'loading' ? <LoaderCircle className="spin" /> : state ? <Square /> : <Volume2 />}
      {state ? 'Stop' : 'Listen'}
    </button>
  )
}
