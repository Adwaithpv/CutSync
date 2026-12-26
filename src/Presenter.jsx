import React, { useState } from 'react'
import { asset } from './runtime'
import { AudioLines, LoaderCircle, Pause, Play, Square, Volume2, Languages } from 'lucide-react'
import { MontyActor } from './MontyActor'
import { langs, request } from './data'
import { demo } from './preview'
import useMontySpeech from './useMontySpeech'

const active = (status) => ['loading', 'playing', 'paused'].includes(status)

export function StudioScene({ speech, regions, index = 0, choose, portrait }) {
  // One 600 × 290 artboard, with the same target for the rig and the hit area.
  const pins = regions?.map(([id, name, x, y]) => ({ id, name, x: 303 + x * 2.88, y: 6 + y * 2.88 }))
  const area = pins?.[index]
  const target = area ? [area.x - 26, area.y + 10] : portrait ? [386, 79] : [324, 156]
  return (
    <div
      className="montyScene"
      data-area={area?.id || (portrait ? 'style' : 'note')}
      data-state={speech.status}
    >
      <i className="glint" aria-hidden="true" />
      <i className="glint second" aria-hidden="true" />
      {portrait ? (
        <div className="stylePrint">
          <img alt={portrait.alt} src={portrait.src} />
          <span role="status">
            {portrait.fitting && <LoaderCircle className="spin" />}
            {portrait.label}
          </span>
        </div>
      ) : (
        <img
          className="profilePrint"
          src={asset('regions.png')}
          alt="Illustrated guide to haircut areas"
        />
      )}
      <MontyActor target={target} status={speech.status} level={speech.level} />
      {pins?.map(({ id, name, x, y }, i) => (
        <button
          key={id}
          className="areaPin"
          aria-label={'Show ' + name}
          aria-pressed={index === i}
          title={name}
          style={{ left: x / 6 + '%', top: y / 2.9 + '%' }}
          onClick={() => choose(i)}
        >
          {i + 1}
        </button>
      ))}
    </div>
  )
}

export function Transport({
  speech,
  label,
  compact = false,
  extra,
  config,
  connect,
  language,
  disabled = false,
}) {
  const { status, play, pause, resume, stop, error } = speech
  const live = active(status),
    paused = status === 'paused',
    loading = status === 'loading'
  return (
    <div className={'montyPlayer' + (compact ? ' miniPlayer' : '')}>
      <div className="transport">
        {live ? (
          <>
            <button className="primary fill" onClick={paused ? resume : pause}>
              {paused ? <Play /> : <Pause />}
              {paused ? 'Resume' : 'Pause'}
            </button>
            <button className="outline" onClick={stop}>
              <Square />
              Stop
            </button>
          </>
        ) : (
          <>
            <button className="primary fill" disabled={disabled} onClick={() => play()}>
              {compact ? <Volume2 /> : <AudioLines />}
              {label}
            </button>
            {extra}
          </>
        )}
      </div>
      {!compact && (
        <div className="narrationStatus">
          <span role="status">
            {loading ? (
              <>
                <LoaderCircle className="spin" /> Preparing voice…
              </>
            ) : (
              (status === 'ended' ? 'Finished · ' : paused ? 'Paused · ' : '') +
              (config.enabled ? 'Sarvam Bulbul' : 'Device voice') +
              ' · ' +
              langs[language]
            )}
          </span>
          {!config.enabled && connect && (
            <button
              className="textBtn"
              onClick={() => {
                stop()
                connect()
              }}
            >
              Connect Sarvam
            </button>
          )}
        </div>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </div>
  )
}

export function RecommendationShow({ result, source, preview, fitting, config, connect, preference }) {
  const [language, setLanguage] = useState('en-IN')
  const [pending, setPending] = useState('')
  const [error, setError] = useState('')
  const [copy, setCopy] = useState({})
  const lead = result.original
    ? 'For today, I’d work with the'
    : preference === 'More volume'
      ? 'For more volume, I’d try the'
      : preference === 'Low upkeep'
        ? 'For an easy routine, I’d try the'
        : preference === 'Keep it long'
          ? 'To keep some length, I’d try the'
          : 'My pick for you is the'
  const pitch = result.title ? result.reason : lead + ' ' + result.style + '. ' + result.reason
  const lines = [copy[language] || pitch]
  const speech = useMontySpeech({ lines, language, config })
  const sample = source === demo
  const portrait = {
    src: preview?.image || source,
    alt:
      !preview || preview.original
        ? 'Original portrait'
        : sample
          ? 'Sample preview'
          : 'Recommended cut on your photo',
    label: fitting
      ? 'Fitting…'
      : !preview || preview.original
        ? 'Original photo'
        : sample
          ? 'Sample preview'
          : 'Your preview',
    fitting,
  }
  async function translate(to) {
    speech.stop()
    setError('')
    if (to !== 'en-IN' && !copy[to]) {
      setPending(to)
      try {
        const { text } = await request('translate', { text: pitch, from: 'en-IN', to }, config.key)
        setCopy((c) => ({ ...c, [to]: text }))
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
    <section className="recommendShow">
      <StudioScene speech={speech} portrait={portrait} />
      <div className="row recHeading">
        <div>
          <div className="kicker">{result.original ? 'Monty’s plan for today' : 'Monty’s pick'}</div>
          <h3>{result.title || result.style}</h3>
          {result.title && <small>Adapted from {result.style}</small>}
        </div>
        {config.enabled && (
          <label className="recLang">
            <Languages />
            <select
              aria-label="Recommendation language"
              value={pending || language}
              disabled={!!pending}
              onChange={(e) => translate(e.target.value)}
            >
              {Object.entries(langs).map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <p lang={language}>{language === 'en-IN' ? result.reason : lines[0]}</p>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <Transport
        speech={speech}
        label={pending ? 'Translating…' : 'Hear recommendation'}
        disabled={!!pending}
        {...{ config, connect, language }}
      />
    </section>
  )
}
