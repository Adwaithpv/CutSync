import React, { useLayoutEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  ChevronRight,
  MessageCircle,
  Languages,
  Sparkles,
  Scissors,
  Pencil,
  Check,
} from 'lucide-react'
import { Dialog, Info } from './components'
import { MontyActor } from './MontyActor'
import { StudioScene, Transport } from './Presenter'
import useMontySpeech from './useMontySpeech'
import { guideFor } from './cutGuide'
import { localLines } from './plan'
import { langs, request, fields } from './data'

export function Heading({ title, children }) {
  const words = title.split(' ')
  const last = words.pop()
  return (
    <div className="headline">
      <h1>
        {words.join(' ')}{' '}
        <em>
          {last}
          <svg aria-hidden="true" viewBox="0 0 130 13" preserveAspectRatio="none">
            <path d="M2 8Q53 -1 123 3Q131 4 128 7Q67 5 8 13Q11 10 2 11Q-1 10 2 8Z" fill="currentColor" />
          </svg>
        </em>
        <svg className="flourish" aria-hidden="true" viewBox="0 0 45 42">
          <path
            d="M18 2Q18 17 33 19Q18 21 18 37Q16 21 2 19Q16 17 18 2Z"
            fill="var(--gold)"
            stroke="currentColor"
            strokeLinejoin="round"
          />
          <path d="M36 22Q36 31 44 32Q36 33 36 42Q35 33 28 32Q35 31 36 22Z" fill="currentColor" />
        </svg>
      </h1>
      {children}
    </div>
  )
}

function Portrait({ speech }) {
  return (
    <span className="monty" aria-hidden="true">
      <MontyActor status={speech?.status} level={speech?.level} quiet={!speech} />
      <svg viewBox="0 0 36 40" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round">
        <path d="M6 15 14 3M14 21 31 13M18 29 30 31" />
      </svg>
    </span>
  )
}

export function Monty({ cut, onOpen, loading }) {
  const { intro } = guideFor(cut)
  return (
    <button
      className="guideTeaser"
      aria-haspopup="dialog"
      disabled={loading}
      onClick={onOpen}
      title="Get Monty’s styling tips and hear the guide"
    >
      <Portrait />
      <span className="montyText" key={cut.style.id} aria-live="polite" aria-atomic="true">
        <span className="kicker">Monty’s take</span>
        <strong>{cut.advice?.title || cut.style.name}</strong>
        <span className="blurb">
          {cut.advice?.original || cut.advice?.ready === false
            ? 'Hear what to keep and what to ask your barber.'
            : intro}
        </span>
      </span>
      <span className="intoGuide">
        <ChevronRight />
      </span>
    </button>
  )
}

const sections = [
  ['intro', 'The look', Scissors],
  ['styling', 'How to style it', Sparkles],
  ['ask', 'Ask your barber', MessageCircle],
]

export function GuideDialog({ cut, config, settings, close, plan }) {
  const cache = useRef({ 'en-IN': guideFor(cut) })
  const [language, setLanguage] = useState('en-IN')
  const [pending, setPending] = useState('')
  const [error, setError] = useState('')
  const text = cache.current[language]
  const speech = useMontySpeech({
    lines: [sections.map(([field]) => text[field]).join(' ')],
    language,
    config,
  })
  async function translate(to) {
    speech.stop()
    setError('')
    if (!cache.current[to]) {
      setPending(to)
      try {
        const parts = await Promise.all(
          sections.map(async ([field]) => {
            const result = await request(
              'translate',
              { from: 'en-IN', to, text: cache.current['en-IN'][field] },
              config.key,
            )
            return [field, result.text]
          }),
        )
        cache.current[to] = Object.fromEntries(parts)
      } catch (e) {
        setError(e.message)
        return
      } finally {
        setPending('')
      }
    }
    setLanguage(to)
  }
  return (
    <Dialog title="Monty’s cut guide" close={close}>
      <div className="guideHeader">
        <Portrait speech={speech} />
        <div>
          <span className="kicker">
            {cut.style.length === 'Custom' ? 'Your inspiration' : cut.style.length + ' hair'}
          </span>
          <h3>{cut.style.name}</h3>
        </div>
        <img className="guideStyle" src={cut.style.src} alt={cut.style.name} />
      </div>
      <div className="guideActions">
        {config.enabled ? (
          <label>
            <Languages />
            <select
              aria-label="Guide language"
              disabled={!!pending}
              value={pending || language}
              onChange={(e) => translate(e.target.value)}
            >
              {Object.entries(langs).map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <button className="textBtn" onClick={settings}>
            <Languages /> Enable translations
          </button>
        )}
        {pending ? (
          <span role="status">Translating…</span>
        ) : (
          <Transport compact speech={speech} label="Listen" {...{ config, language }} />
        )}
      </div>
      {error && <Info>{error}</Info>}
      <div className="guideLines" aria-live="polite" aria-busy={!!pending}>
        {sections.map(([field, label, Icon]) => (
          <section key={field}>
            <h4>
              <Icon />
              {label}
            </h4>
            <p lang={language}>{text[field]}</p>
          </section>
        ))}
      </div>
      <button className="primary wide" onClick={plan}>
        Create barber plan <ArrowRight />
      </button>
    </Dialog>
  )
}

// Markers are percentages of the illustrated profile, never estimates from a selfie.
// Their order follows localLines() so every explanation uses the current plan.
const areas = [
  [
    'top',
    'Top',
    44,
    14,
    {
      trim: 'Your barber will tidy the ends and keep most of the length on top.',
      keep: 'The hair on top stays at its current length. Show your barber where it falls naturally.',
      short: 'The top gets shorter. Have your barber show you how much will stay before cutting.',
    },
  ],
  [
    'sides',
    'Sides',
    32,
    36,
    {
      low: 'A low taper shortens the hair gradually just above your ears.',
      mid: 'The blend from shorter to longer hair starts halfway up the sides.',
      high: 'Short hair reaches high up the sides, leaving more contrast with the top.',
      natural: 'Keep the sides at a natural length, without a fade.',
    },
  ],
  [
    'skin',
    'Skin fade',
    54,
    39,
    {
      true: 'A skin fade can expose your scalp at the bottom. Confirm how close to go.',
      false: 'Leave enough hair to cover your scalp. Skip the zero guard and razor.',
    },
  ],
  [
    'fringe',
    'Fringe',
    77,
    21,
    {
      keep: 'The fringe is the hair at the front. Leave its length as it is.',
      trim: 'Just the ends at the front come off. Point to where you want the fringe to sit.',
      off: 'Style the hair away from your forehead. Agree on its length before trimming.',
    },
  ],
  [
    'neck',
    'Neckline',
    27,
    59,
    {
      square: 'The hairline at the back ends in a straight line with sharp corners.',
      round: 'The corners curve softly around the back of your neck.',
      natural: 'The lower edge follows the way your hair grows at the back of your neck.',
    },
  ],
]

export function CutMap({ plan, config, customer, barber, edit, close, connect, note }) {
  const [selected, setIndex] = useState(0)
  const [preview, setPreview] = useState(false)
  const language = preview ? 'en-IN' : barber.used
  const translated = note ? [...barber.lines, note] : barber.lines
  const lines = preview ? [...localLines(plan, language), ...(note ? [plan.note] : [])] : translated
  const index = Math.min(selected, lines.length - 1)
  const speech = useMontySpeech({ lines, language, config, onIndex: setIndex })
  const { play } = speech
  useLayoutEffect(() => {
    if (preview) play()
  }, [preview, play])
  const [field, name, , , explanation] = areas[index] || []
  function select(i) {
    speech.stop()
    setIndex(i)
  }
  const last = index === lines.length - 1
  const second = preview ? translated[index] : field ? customer.lines[index] : customer.note
  const subtitleLanguage = preview ? barber.used : customer.used
  return (
    <Dialog title="Monty’s cut map" close={close}>
      <div className="walkthrough">
        <StudioScene {...{ speech, index }} regions={areas} choose={select} />
        <div className="areaTabs" role="group" aria-label="Haircut areas">
          {lines.map((_, i) => (
            <button key={i} aria-pressed={index === i} onClick={() => select(i)}>
              {areas[i]?.[1] || 'Note'}
            </button>
          ))}
        </div>
        <div className="mapDetail" aria-live="polite">
          <div>
            <span className="kicker">
              {field ? name + ' · ' + fields[field][1][plan[field]] : 'Extra instructions'}
            </span>
            {field && <p>{explanation[plan[field]]}</p>}
          </div>
          <span className="partCount">
            {index + 1} / {lines.length}
          </span>
        </div>
        <div className="spokenCaption" aria-live="polite">
          <p className="mapWords" lang={language}>
            {lines[index]}
          </p>
          {subtitleLanguage !== language && second !== lines[index] && (
            <p className="muted mapWords" lang={subtitleLanguage}>
              {second}
            </p>
          )}
        </div>
        {plan.note && !note && (
          <p className="muted">
            Your extra note could not be translated. Show it separately before the cut.
          </p>
        )}
        <Transport
          speech={speech}
          label="Explain full cut"
          language={language}
          config={config}
          connect={() => {
            setPreview(false)
            connect()
          }}
          extra={
            <button className="outline" onClick={() => speech.play(index, true)}>
              <MessageCircle />
              This part
            </button>
          }
        />
        {!config.enabled && language !== 'en-IN' && speech.error && (
          <button className="outline wide" onClick={() => setPreview(true)}>
            Preview in English
          </button>
        )}
        {preview && (
          <button className="textBtn" onClick={() => setPreview(false)}>
            Back to {langs[barber.used]}
          </button>
        )}
        <div className="row stepTools">
          <button className="textBtn" onClick={edit}>
            <Pencil /> Edit plan
          </button>
          <button className="textBtn" onClick={() => (last ? close() : select(index + 1))}>
            {last ? 'Done' : 'Next area'} {last ? <Check /> : <ArrowRight />}
          </button>
        </div>
      </div>
    </Dialog>
  )
}
