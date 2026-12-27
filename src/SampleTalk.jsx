import React, { useEffect, useRef, useState } from 'react'
import { ArrowRight, Check, Play, RotateCcw, SkipForward } from 'lucide-react'
import { Dialog, Info } from './components'
import { fields, langs } from './data'
import { detectConflict, localLines } from './plan'
import { openClip, pieces } from './recorded'
import { useQuietRadio } from './radioFocus'
import { useStage } from './shop/stage'
import { play as sound } from './shop/sound'

/** A short talk in two languages at the chair. Every reply in it came from
 * Sarvam and was recorded, so it can be tried without an account. The person
 * watching takes the customer's part and answers each suggestion. */
export function SampleTalk({ pack, close, apply, connect, begin }) {
  const { talk, made } = pack
  const [turn, setTurn] = useState(-1)
  // hear: the speaker. read: the translation. decide: a proposed change. tell: Monty.
  const [phase, setPhase] = useState('intro')
  const [plan, setPlan] = useState(talk.plan)
  const player = useRef(null)
  const run = useRef(0)
  const end = useRef(null)
  const now = talk.turns[turn]
  const changes = phase === 'decide' ? now.answer.changes : null
  const changed = Object.keys(now?.answer.changes || {})[0]
  const speaking = ['hear', 'read', 'tell'].includes(phase)
  useQuietRadio(speaking)
  // The customer in the chair shows what the suggestion would look like.
  useStage({ draft: { ...plan, ...changes }, field: turn < 0 ? null : changed })
  useEffect(
    () => () => {
      run.current++
      player.current?.pause()
    },
    [],
  )
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [turn, phase])

  async function say(names, next) {
    const id = ++run.current
    const later = () => id === run.current && next()
    try {
      const { audio } = await openClip(names)
      if (id !== run.current) return
      const element = player.current
      element.src = audio
      element.onended = later
      await element.play()
    } catch {
      // Without sound the words are still there to read.
      if (id === run.current) setTimeout(later, 2600)
    }
  }
  function hear(i) {
    setTurn(i)
    setPhase('hear')
    say(talk.turns[i].voice, () => read(i))
  }
  function read(i) {
    setPhase('read')
    say(talk.turns[i].translation.voice, () => setPhase('decide'))
  }
  function start() {
    player.current ??= new Audio()
    setPlan(talk.plan)
    hear(0)
  }
  function skip() {
    run.current++
    player.current?.pause()
    if (phase === 'hear') read(turn)
    else setPhase(phase === 'read' ? 'decide' : 'done')
  }
  function decide() {
    const next = now.accept ? { ...plan, ...now.answer.changes } : plan
    sound(now.accept ? 'stamp' : 'tap')
    setPlan(next)
    if (now.accept) apply?.(next)
    if (turn + 1 < talk.turns.length) return hear(turn + 1)
    setPhase('tell')
    const [line] = agreed(next)
    say(pieces(line, talk.barber, pack) || '', () => setPhase('done'))
  }
  const agreed = (p) => {
    const last = Object.keys(talk.turns.at(-1).answer.changes)[0]
    const at = Object.keys(fields).indexOf(last)
    return [talk.barber, talk.customer].map((l) => localLines(p, l)[at])
  }
  // Each change as the full sentence it would put in the plan.
  const lines = (changes) =>
    Object.keys(fields).flatMap((key, i) =>
      Object.hasOwn(changes, key) ? localLines({ ...talk.plan, ...changes }, talk.customer)[i] : [],
    )
  const name = (role) => (role === 'barber' ? 'Barber' : 'You') + ' · ' + langs[talk[role]]
  const other = (role) => (role === 'barber' ? 'customer' : 'barber')

  return (
    <Dialog title="Sample talk" close={close} aside>
      <p className="muted intro">
        The barber speaks {langs[talk.barber]}. You speak {langs[talk.customer]}. Sarvam listens,
        translates and checks each change against your plan.
      </p>
      {phase === 'intro' && (
        <button className="primary wide" onClick={start}>
          <Play /> Start the talk
        </button>
      )}
      <div className="sampleTalk" aria-live="polite">
        {talk.turns.slice(0, turn + 1).map((t, i) => {
          const open = i === turn
          const heard = !open || phase !== 'hear'
          const shown = !open || !['hear', 'read'].includes(phase)
          const reason = detectConflict(talk.plan, t.answer.changes) || t.answer.reason
          return (
            <article key={i} className={'turn ' + t.role}>
              <h3>{name(t.role)}</h3>
              <div className="bubble">
                {heard ? (
                  <p lang={talk[t.role]}>{t.heard}</p>
                ) : (
                  <p className="listening" role="status">
                    <i aria-hidden="true" />
                    <i aria-hidden="true" />
                    <i aria-hidden="true" /> Listening…
                  </p>
                )}
                {heard && (
                  <p className="translated" lang={t.translation.lang}>
                    <small>For the {other(t.role)}</small>
                    {t.translation.text}
                  </p>
                )}
              </div>
              {shown && (
                <div className="suggestion">
                  {lines(t.answer.changes).map((line) => (
                    <p key={line} className="newLine">
                      <small>{t.accept ? 'Your plan would now say' : 'Your plan would then say'}</small>
                      {line}
                    </p>
                  ))}
                  {reason && <Info>{reason}</Info>}
                  {open && phase === 'decide' ? (
                    <button className="primary wide" onClick={decide}>
                      {t.accept ? 'Accept this change' : 'Keep my plan'} <Check />
                    </button>
                  ) : (
                    <p className="decision">
                      <Check /> {t.accept ? 'You accepted this change.' : 'You kept your plan.'}
                    </p>
                  )}
                </div>
              )}
            </article>
          )
        })}
        {['tell', 'done'].includes(phase) && (
          <article className="turn reader">
            <h3>Monty · {langs[talk.barber]}</h3>
            <div className="bubble">
              <p lang={talk.barber}>{agreed(plan)[0]}</p>
              <p className="translated" lang={talk.customer}>
                <small>What the barber hears</small>
                {agreed(plan)[1]}
              </p>
            </div>
          </article>
        )}
      </div>
      {speaking && (
        <button className="textBtn" onClick={skip}>
          <SkipForward /> Skip the sound
        </button>
      )}
      {phase === 'done' && (
        <div className="talkEnd">
          <button className="primary wide" onClick={begin || close}>
            {begin ? 'Plan my own cut' : 'Done'} {begin ? <ArrowRight /> : <Check />}
          </button>
          <button className="textBtn" onClick={start}>
            <RotateCcw /> Play again
          </button>
          <button className="textBtn" onClick={connect}>
            Speak it yourself with a Sarvam key <ArrowRight />
          </button>
        </div>
      )}
      <p className="muted madeBy" ref={end}>
        Real Sarvam replies, recorded on{' '}
        {new Date(made).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}.
        Saaras listens, Sarvam 105B translates, Prism finds what would change in the plan, and Bulbul
        speaks. Both speakers are computer voices.
      </p>
    </Dialog>
  )
}
