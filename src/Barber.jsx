import React, { useState, useRef, useEffect } from 'react'
import { useQuietRadio } from './radioFocus'
import {
  ArrowRight,
  AudioLines,
  Check,
  ArrowLeft,
  Bookmark,
  Languages,
  MessageCircle,
  Mic,
  Square,
  X,
  Printer,
  Camera,
  ImagePlus,
  Images,
  CheckCheck,
  Expand,
  ChevronRight,
  Pencil,
  Armchair,
  Ellipsis,
  Map as MapIcon,
} from 'lucide-react'
import { fields, langs, nativeLangs, readFile, request } from './data'
import { HaircutView, PartIcon } from './BarberView'
import { localLines, localParts, localChecks, localConsult, detectConflict } from './plan'
import { localHairNote } from './hairNotes'
import { Dialog, Info } from './components'
import Voice from './Voice'
import { SampleTalk } from './SampleTalk'
import { usePack, warm } from './recorded'
import { MontyActor } from './MontyActor'
import { Heading, CutMap } from './Monty'
import { ReferenceStrip } from './References'
import { demo } from './preview'
import { useStage } from './shop/stage'
import { play } from './shop/sound'
import { handover, useScreenOn } from './visit'
import { chairWord } from './chair'
import './handoff.css'

const labels = ['Top', 'Sides', 'Skin fade', 'Fringe', 'Neckline']
const options = Object.keys(fields)
const english = 'en-IN'
/** A word for both: the barber's large, the customer's small beneath it. */
function Both({ word, first, second }) {
  const [a, b] = [chairWord(word, first), chairWord(word, second)]
  return (
    <span className="both">
      <strong lang={a.lang}>{a.text}</strong>{' '}
      {a.lang !== b.lang && <small lang={b.lang}>{b.text}</small>}
    </span>
  )
}
function PlanEdit({ cut, apply, close, field }) {
  const selected = useRef(null)
  useEffect(() => {
    selected.current?.focus({ preventScroll: true })
    selected.current?.scrollIntoView({ block: 'nearest' })
  }, [])
  const [draft, set] = useState(cut.plan)
  const [part, setPart] = useState(field)
  // The customer in the chair shows every change before it is accepted.
  useStage({ draft, field: part || 'fringe' })
  const reason = detectConflict(cut.plan, draft)
  const bad = draft.sides === 'natural' && draft.skin
  return (
    <Dialog title="Edit haircut plan" close={close} aside>
      <p className="muted intro">
        Agree on exact lengths together before cutting. Changes restart the checkpoints.
      </p>
      {options.map((k) => (
        <div className="editField" key={k} role="group" aria-label={fields[k][0]}>
          <h4>{fields[k][0]}</h4>
          <div className="pills">
            {Object.entries(fields[k][1]).map(([value, label]) => (
              <button
                key={value}
                ref={field === k && String(cut.plan[k]) === value ? selected : null}
                aria-pressed={String(draft[k]) === value}
                className={String(draft[k]) === value ? 'on' : ''}
                onClick={() => {
                  setPart(k)
                  set({ ...draft, [k]: k === 'skin' ? value === 'true' : value })
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      ))}
      <label className="field">
        Extra instructions in English
        <textarea
          maxLength={800}
          value={draft.note}
          rows="2"
          onChange={(e) => set({ ...draft, note: e.target.value })}
          placeholder="Example — Leave my sideburns alone."
        />
      </label>
      {(bad || reason) && (
        <Info>{bad ? 'Choose a taper or fade height to allow a skin fade.' : reason}</Info>
      )}
      <button
        className="primary wide"
        disabled={bad}
        onClick={() => {
          apply(draft)
          close()
        }}
      >
        Update plan <Check />
      </button>
    </Dialog>
  )
}
function Talk({ cut, language, customer, cfg, close, apply, notify, settings, manual, sample }) {
  const [role, setRole] = useState('barber'),
    [text, setText] = useState(''),
    [busy, setBusy] = useState(false),
    [err, error] = useState(''),
    [recording, setRecording] = useState(false),
    [answer, setAnswer] = useState(null)
  useQuietRadio(recording)
  const rec = useRef(null),
    cancel = useRef(false),
    clock = useRef(null)
  const from = role === 'customer' ? customer : language,
    to = role === 'customer' ? language : customer
  useEffect(
    () => () => {
      cancel.current = true
      clearTimeout(clock.current)
      if (rec.current?.state === 'recording') rec.current.stop()
    },
    [],
  )
  async function mic() {
    if (!cfg.enabled) return settings()
    if (recording) {
      rec.current?.stop()
      return
    }
    error('')
    try {
      if (!navigator.mediaDevices || !window.MediaRecorder)
        throw Error('Microphone recording is unavailable here. Type instead.')
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (cancel.current) {
        stream.getTracks().forEach((t) => t.stop())
        return
      }
      const chunks = []
      let recorder
      try {
        recorder = new MediaRecorder(stream)
      } catch (e) {
        stream.getTracks().forEach((t) => t.stop())
        throw e
      }
      rec.current = recorder
      recorder.ondataavailable = (e) => chunks.push(e.data)
      recorder.onstop = async () => {
        clearTimeout(clock.current)
        stream.getTracks().forEach((t) => t.stop())
        if (cancel.current) return
        setRecording(false)
        setBusy(true)
        try {
          const data = await readFile(new Blob(chunks, { type: recorder.mimeType.split(';')[0] }))
          const r = await request('transcribe', { lang: from, audio: data }, cfg.key)
          setText(r.text)
        } catch (e) {
          error(e.message)
        } finally {
          setBusy(false)
        }
      }
      recorder.start()
      setRecording(true)
      clock.current = setTimeout(() => {
        if (recorder.state === 'recording') recorder.stop()
      }, 27000)
    } catch (e) {
      error(e.message || 'Microphone unavailable. Type instead.')
    }
  }
  async function analyze() {
    error('')
    setBusy(true)
    try {
      const body = { plan: cut.plan, style: cut.style.name, text, lang: from, role }
      const res = cfg.enabled
        ? await request('consult', body, cfg.key)
        : localConsult(text, cut.plan, role)
      const why = detectConflict(cut.plan, res.changes) || res.reason
      let translation = ''
      if (cfg.enabled && from !== to) {
        try {
          translation = (await request('interpret', { text, from, to, role }, cfg.key)).text
        } catch (e) {
          error(e.message + ' Original shown.')
        }
      }
      setAnswer({ ...res, reason: why, translation })
    } catch (e) {
      error(e.message)
    } finally {
      setBusy(false)
    }
  }
  const needsHeight =
    answer &&
    (answer.changes.skin ?? cut.plan.skin) &&
    (answer.changes.sides ?? cut.plan.sides) === 'natural'
  const proposalLang = answer
    ? [...new Set([language, customer])].filter((lang) => nativeLangs.includes(lang) && lang !== english)
    : []
  return (
    <Dialog title="Discuss a change" close={close}>
      <p className="muted intro">
        {cfg.enabled
          ? 'Record one person at a time, then review the words before sending.'
          : 'Local mode recognises common English, Hindi and Hinglish requests. Connect Sarvam for voice and free-form translation.'}
      </p>
      {!answer ? (
        <>
          {sample && (
            <button className="sampleInvite" onClick={sample}>
              <AudioLines />
              <span>
                <strong>Hear a sample talk</strong>
                <small>A barber and a customer agree in two languages</small>
              </span>
              <ArrowRight />
            </button>
          )}
          <div className="roleSwitch">
            {['barber', 'customer'].map((r) => (
              <button
                key={r}
                disabled={busy || recording}
                className={role === r ? 'selected' : ''}
                onClick={() => setRole(r)}
              >
                {r === 'barber' ? 'Barber' : 'Customer'} · {langs[r === 'barber' ? language : customer]}
              </button>
            ))}
          </div>
          <label className="field">
            What would you like to change?
            <textarea
              rows={3}
              disabled={busy || recording}
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={1800}
              placeholder="Type a request or use the microphone"
            />
          </label>
          {!recording && !busy && (
            <div className="pills examples">
              {['Neeche se zero kar dete hain', 'Round the neckline', 'Keep the top long'].map((m) => (
                <button onClick={() => setText(m)} key={m}>
                  {m}
                </button>
              ))}
            </div>
          )}
          <div className="btns">
            <button className="outline" disabled={busy} onClick={mic}>
              {recording ? (
                <>
                  <Square />
                  Stop
                </>
              ) : (
                <>
                  <Mic />
                  {cfg.enabled ? 'Speak' : 'Set up voice'}
                </>
              )}
            </button>
            <button
              className="primary fill"
              disabled={busy || recording || !text.trim()}
              onClick={analyze}
            >
              {busy ? 'Working…' : 'Review'} <ArrowRight />
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="bubble">{text}</div>
          {answer.translation && (
            <div className="response">
              <span>{langs[to]}</span>
              <h3>{answer.translation}</h3>
              <Voice text={answer.translation} language={to} cfg={cfg} notify={notify} />
            </div>
          )}
          <p>{answer.summary}</p>
          {(answer.reason || answer.conflict) && (
            <Info>{answer.reason || 'Double-check this change together before accepting.'}</Info>
          )}
          {Object.entries(answer.changes).map(([key, val]) => (
            <div key={key} className="difference">
              <b>{fields[key]?.[0] || 'Note'}</b>
              {key === 'note' ? (
                <span>{val}</span>
              ) : (
                <>
                  <s>{fields[key][1][cut.plan[key]]}</s>
                  <ArrowRight />
                  <strong>{fields[key][1][val]}</strong>
                </>
              )}
            </div>
          ))}
          {proposalLang.map((lang) => {
            const lines = localLines({ ...cut.plan, ...answer.changes }, lang).filter((_, index) =>
              Object.hasOwn(answer.changes, options[index]),
            )
            return lines.length ? (
              <p key={lang} className="muted" lang={lang}>
                {lines.join(' ')}
              </p>
            ) : null
          })}
          {answer.question && (
            <p>
              <strong>{answer.question}</strong>
            </p>
          )}
          {(answer.question || needsHeight) && (
            <button className="textBtn" onClick={manual}>
              <Pencil />
              Enter agreed details in Edit plan
            </button>
          )}
          {needsHeight && <Info>Select a fade height in Edit plan before allowing a skin fade.</Info>}
          <p className="muted">
            {cfg.enabled ? 'Sarvam 105B' + (answer.prism ? ' + Prism' : '') : 'Local phrase check'} ·
            Review together before accepting.
          </p>
          <div className="btns">
            <button className="outline" onClick={close}>
              Keep plan
            </button>
            {Object.keys(answer.changes).length > 0 && !needsHeight && !answer.question ? (
              <button
                className="primary fill"
                onClick={() => {
                  apply({ ...cut.plan, ...answer.changes })
                  close()
                }}
              >
                Accept change <Check />
              </button>
            ) : (
              <button className="primary fill" onClick={() => setAnswer(null)}>
                Clarify request
              </button>
            )}
          </div>
        </>
      )}
      {err && <Info>{err}</Info>}
    </Dialog>
  )
}
export default function Barber({
  cut,
  arrive,
  update,
  onBack,
  onSave,
  onExtra,
  onReference,
  config,
  notify,
  settings,
  connect,
  person,
  setPerson,
  tour,
  leaveTour,
}) {
  const [modal, setModal] = useState(tour ? 'sample' : ''),
    [active, setActive] = useState(
      cut.finish && cut.step === 4
        ? 'finish'
        : cut.quick
          ? 'reference'
          : cut.advice?.original || cut.advice?.ready === false
            ? 'original'
            : 'preview',
    ),
    [editField, setEditField] = useState(null),
    [pending, setPending] = useState(false),
    [extra, setExtra] = useState(null),
    [error, setError] = useState('')
  const visit = !!cut.visit
  useScreenOn(visit && cut.step !== 4)
  const { plan, step } = cut,
    language = person.barber
  const editedLook =
    cut.style.id !== 'custom' &&
    (plan.skin ||
      ['top', 'sides', 'fringe', 'neck'].some(
        (key) => plan[key] !== (cut.advice?.plan || cut.style)[key],
      ))
  // Nothing beside the picture and the steps, unless it changes what to do.
  const quiet =
    visit &&
    !editedLook &&
    !cut.references?.length &&
    !cut.extra &&
    !cut.finish &&
    (!cut.advice || (cut.advice.ready && !cut.advice.original))
  const close = () => setModal('')
  const activeImg = {
    preview: cut.preview?.image || cut.source,
    reference: cut.style.src,
    original: cut.source,
    extra: cut.extra,
    finish: cut.finish,
  }[active]
  const last = useRef({ extra: cut.extra, finish: cut.finish })
  useEffect(() => {
    for (const k of ['extra', 'finish'])
      if (cut[k] !== last.current[k]) {
        setActive(
          cut[k]
            ? k
            : cut.quick
              ? 'reference'
              : cut.advice?.original || cut.advice?.ready === false
                ? 'original'
                : 'preview',
        )
        last.current[k] = cut[k]
      }
  }, [cut.extra, cut.finish])
  function openEditor(field = null) {
    setEditField(field)
    setModal('edit')
  }
  const edit = (draft) => {
    update({ plan: draft, step: 0 })
    notify('Plan updated. Review together before cutting.')
  }
  useEffect(() => {
    window.speechSynthesis?.getVoices()
  }, [])
  useEffect(() => {
    let stale = false
    setError('')
    setExtra(null)
    const wants = [...new Set([language, person.customer])]
    const needs = wants.filter(
      (l) => !nativeLangs.includes(l) || (plan.note && l !== english && !localHairNote(cut, l)),
    )
    if (!needs.length || !config.enabled) {
      setPending(false)
      return
    }
    setPending(true)
    async function load() {
      const data = {}
      for (const l of needs) {
        const translate = async (text) =>
          (await request('translate', { text, from: english, to: l }, config.key)).text
        if (!nativeLangs.includes(l)) {
          const source = [...localLines(plan, english), ...localChecks(english)]
          const lines = (await translate(source.join('\n')))
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean)
          if (lines.length !== 8)
            throw Error('Translation formatting changed. Switch to a built-in language.')
          data[l] = { lines: lines.slice(0, 5), checks: lines.slice(5) }
        }
        if (plan.note && l !== english) data[l] = { ...data[l], note: await translate(plan.note) }
      }
      return data
    }
    load()
      .then((data) => {
        if (!stale) setExtra(data)
      })
      .catch((e) => {
        if (!stale) setError(e.message + ' English shown where needed.')
      })
      .finally(() => {
        if (!stale) setPending(false)
      })
    return () => {
      stale = true
    }
  }, [plan, language, person.customer, config.enabled, config.key])
  function pack(lang) {
    const available = extra?.[lang],
      used = nativeLangs.includes(lang) || available?.lines ? lang : english
    return {
      lines: available?.lines || localLines(plan, used),
      checks: available?.checks || localChecks(used),
      note: available?.note || localHairNote(cut, used) || plan.note,
      used,
    }
  }
  const a = pack(language),
    b = pack(person.customer),
    different = a.used !== b.used
  const choose = (role) => (
    <label className="lang">
      <span>{role === 'barber' ? 'Barber' : 'Customer'}</span>
      <select
        aria-label={(role === 'barber' ? 'Barber' : 'Customer') + '’s language'}
        value={person[role]}
        onChange={(e) => setPerson({ ...person, [role]: e.target.value })}
      >
        {Object.entries(langs).map(([k, v]) => (
          <option key={k} value={k} disabled={!config.enabled && !nativeLangs.includes(k)}>
            {v}
            {!config.enabled && !nativeLangs.includes(k) ? ' · Sarvam' : ''}
          </option>
        ))}
      </select>
    </label>
  )
  const both = (word) => <Both word={word} first={a.used} second={b.used} />
  const audioNote =
    extra?.[language]?.note || localHairNote(cut, a.used) || (a.used === english ? plan.note : '')
  const parts = localParts(a.used)
  const voices = usePack()
  // Keep the barber's lines on the phone. The salon may have no signal.
  useEffect(() => {
    if (voices && !config.enabled) warm([...a.lines, ...a.checks, audioNote], a.used)
  }, [voices, config.enabled, plan, a.used])
  // The sample talk is about the sample cut. Someone's own plan stays as it is.
  const isSample =
    cut.source === demo &&
    cut.style.id === voices?.talk?.style &&
    [...options, 'note'].every((k) => plan[k] === voices.talk.plan[k])
  const checking = step > 0 && step < 4
  // Pointing at a line of the plan turns the chair to that part of the head.
  const [pointed, point] = useState(null)
  const photos = {
    finish: cut.finish,
    preview: !cut.preview?.original && cut.preview?.image,
    extra: cut.extra,
    reference: cut.style.src,
    // Picked in the chair: there is no photo of the customer to compare with.
    original: !cut.quick && cut.source,
  }
  // In the salon the picture stays in view until the finished cut is revealed.
  const [view, setView] = useState(step === 4 && !cut.finish ? null : active)
  useEffect(() => {
    if (visit && step !== 4) setView(active)
  }, [visit])
  useEffect(() => {
    if (step === 4) setView(cut.finish ? 'finish' : null)
  }, [step, cut.finish])
  useEffect(() => {
    if (cut.extra) setView('extra')
  }, [cut.extra])
  const turned = photos[view] ? null : view
  // The sample talk turns the chair itself.
  const talking = modal === 'sample'
  useStage(
    talking
      ? {}
      : {
          field: visit
            ? step
              ? turned
              : pointed && !photos[view]
                ? pointed
                : turned
            : step
              ? null
              : pointed,
        },
  )
  function show(next) {
    setView(next)
    play('tap')
    if (photos[next]) setActive(next)
  }
  const panel = useRef(null)
  const approval = useRef(null)
  const previousStep = useRef(step)
  useEffect(() => {
    if (previousStep.current === step) return
    previousStep.current = step
    play(step === 4 ? 'bell' : 'stamp')
    const target = step ? panel.current : approval.current
    if (!target) return
    target.focus({ preventScroll: true })
    // From the top when the panel fits there, so the heading is never cut in half.
    const shell = target.closest('.screenScroll')
    const room = shell.getBoundingClientRect()
    const box = target.getBoundingClientRect()
    const fits = box.bottom - room.top + shell.scrollTop <= shell.clientHeight
    shell.scrollTo({
      top: fits ? 0 : box.top - room.top + shell.scrollTop - 14,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    })
  }, [step])

  /** All a barber needs under the thumb. Everything else is behind More. */
  const answers = (text, agree) => (
    <div className="chairBtns" role="group" aria-label="Answers">
      <Voice
        className="listen"
        text={pending ? '' : text}
        language={a.used}
        cfg={config}
        notify={notify}
        label={both}
      />
      <button className="outline talk" onClick={() => setModal('talk')}>
        <MessageCircle />
        {both('talk')}
      </button>
      <button className="primary ok" ref={approval} disabled={pending} onClick={agree}>
        <CheckCheck />
        {both('ok')}
      </button>
    </div>
  )

  return (
    <main className="barber handoff" data-step={step} data-visit={visit}>
      <svg className="leaders" aria-hidden="true">
        {options.map((k) => (
          <g key={k} className={pointed === k ? 'on' : ''}>
            <path data-anchor={'leader:' + k} />
            <circle r="5" />
          </g>
        ))}
      </svg>
      {visit && !talking && (
        <HaircutView
          photos={photos}
          view={view}
          choose={show}
          language={a.used}
          later={cut.advice?.ready === false}
          enlarge={() => setModal('photo')}
        />
      )}
      <div className={'barberGrid' + (step ? ' inProgress' : '')}>
        <div className={'barberVisual' + (quiet ? ' quiet' : '')}>
          <button className="cardPhoto" aria-label="Enlarge haircut" onClick={() => setModal('photo')}>
            <img alt="Haircut to show barber" src={activeImg || cut.source} />
            <span>
              {active === 'extra'
                ? 'Extra angle'
                : active === 'finish'
                  ? 'Finished cut'
                  : active === 'preview' && !cut.preview
                    ? 'Original'
                    : active === 'preview' && cut.advice?.ready === false
                      ? 'Future look'
                      : active}
            </span>
            <Expand aria-hidden="true" />
          </button>
          <div className="thumbs" role="group" aria-label="Haircut photos">
            {['preview', 'reference', 'original', 'extra', 'finish'].map((k) => {
              const src = {
                preview: !cut.preview?.original && cut.preview?.image,
                reference: cut.style.src,
                original: !cut.quick && cut.source,
                extra: cut.extra,
                finish: cut.finish,
              }[k]
              if (!src) return null
              return (
                <button
                  key={k}
                  aria-pressed={active === k}
                  title={k}
                  className={active === k ? 'on' : ''}
                  onClick={() => setActive(k)}
                >
                  <img src={src} alt={k} />
                </button>
              )
            })}
            {!visit && (
              <button onClick={() => onExtra('extra')} title="Add or replace side or back view">
                <ImagePlus />
                Angle
              </button>
            )}
          </div>
          {(active === 'finish' || active === 'extra') && (
            <button
              className="textBtn removeAngle"
              onClick={() => update({ [active]: null, ...(active === 'extra' ? { step: 0 } : {}) })}
            >
              <X />
              Remove {active === 'extra' ? 'angle' : 'final photo'}
            </button>
          )}
          <div className="row photoHeading">
            <h2>{cut.advice?.title || cut.style.name}</h2>
            {!visit && !cut.references?.length && (
              <button
                className="textBtn addBoard"
                aria-label="Add a Pinterest or Instagram reference"
                onClick={() => onReference()}
              >
                <ImagePlus />
                Add reference
              </button>
            )}
          </div>
          {cut.advice?.ready === false && (
            <div className="hairNotice">
              <b>{cut.advice.label} · Reference only</b>
              <p>{cut.advice.reason}</p>
            </div>
          )}
          <p className="muted">
            {editedLook
              ? 'You’ve changed the plan. Follow the new instructions even if the preview looks different.'
              : cut.advice?.ready === false
                ? 'Today, tidy only the edges and keep the length.'
                : cut.advice?.original
                  ? cut.advice.reason
                  : cut.style.detail}
          </p>
          <ReferenceStrip
            refs={cut.references || []}
            inspect={(existing) => onReference({ existing })}
            add={() => onReference()}
          />
        </div>
        <section className="sheet dialogue">
          <span className="namePlate">Monty</span>
          <Heading
            title={
              checking
                ? 'Check your cut'
                : step === 4
                  ? 'Finished cut'
                  : visit
                    ? 'Show your barber'
                    : 'Your barber plan'
            }
          >
            <div className="group tools">
              {visit ? (
                <button
                  className="outline small moreTools"
                  aria-haspopup="dialog"
                  onClick={() => setModal('more')}
                >
                  <Ellipsis />
                  More
                </button>
              ) : (
                <>
                  <button
                    className="outline small returnPreview"
                    onClick={onBack}
                    aria-label="Back to preview"
                    title="Back to preview"
                  >
                    <ArrowLeft />
                    <span>Back to preview</span>
                  </button>
                  <button
                    className="outline small print"
                    aria-label="Print or save PDF"
                    title="Print or save PDF"
                    onClick={() => window.print()}
                  >
                    <Printer />
                  </button>
                </>
              )}
              {step !== 4 && !visit && cut.id && (
                <button
                  className="outline small savePlan"
                  onClick={onSave}
                  aria-label="Save cut"
                  title="Save cut"
                >
                  <Bookmark fill={cut.id ? 'currentColor' : 'none'} />
                  <span>Save cut</span>
                </button>
              )}
            </div>
          </Heading>
          <div className="languages">
            {!visit && choose('customer')}
            <Languages aria-hidden="true" />
            {choose('barber')}
          </div>
          {step === 0 && (
            <p className="handover">
              {visit ? (
                <strong lang={handover[language] ? language : english}>
                  {handover[language] || handover[english]}
                </strong>
              ) : (
                'Check each line now, while you have time. At the salon, your barber can read it or hear it in their language.'
              )}
            </p>
          )}
          {pending && (
            <p className="translationMessage" role="status">
              Translating…
            </p>
          )}
          {error && (
            <div className="translationMessage">
              <Info>{error}</Info>
            </div>
          )}
          {step > 0 && (
            <section className="checkPanel" ref={panel} tabIndex={-1} aria-label="Cut progress">
              <div className="row checkHeader">
                <ol className="stops" aria-label="Checkpoints">
                  {['Sides', 'Fringe', 'Finish'].map((label, i) => (
                    <li
                      key={label}
                      className={i + 1 < step ? 'done' : ''}
                      aria-current={i + 1 === step ? 'step' : undefined}
                    >
                      <span>{i + 1 < step ? <Check aria-label="Complete" /> : i + 1}</span>
                      {label}
                    </li>
                  ))}
                </ol>
              </div>
              {checking ? (
                <>
                  <div aria-live="polite">
                    <h3 lang={a.used}>{a.checks[step - 1]}</h3>
                    {different && <p lang={b.used}>{b.checks[step - 1]}</p>}
                  </div>
                  {answers(a.checks[step - 1], () => update({ step: step + 1 }))}
                </>
              ) : (
                <>
                  <h3>All three checks completed</h3>
                  <p>
                    {cut.finish
                      ? 'Save the photo and plan for your next visit.'
                      : 'Add a photo of the finished cut, or save just the plan and preview.'}
                  </p>
                  <div className="btns">
                    <button className="outline" onClick={() => onExtra('finish')}>
                      <Camera />
                      Final photo
                    </button>
                    <button className="primary fill" onClick={onSave}>
                      Save cut
                      <Bookmark />
                    </button>
                  </div>
                </>
              )}
              <button className="textBtn" onClick={() => update({ step: step - 1 })}>
                <ArrowLeft />
                Back one step
              </button>
            </section>
          )}
          {!visit && (
            <>
              <button
                className="mapInvite"
                aria-label="Monty’s cut map"
                aria-describedby="map-hint"
                aria-haspopup="dialog"
                onClick={() => setModal('map')}
                disabled={pending}
              >
                <MontyActor quiet />
                <span>
                  <strong>Monty’s cut map</strong>
                  <span id="map-hint">
                    Hear each step in <span lang={a.used}>{langs[a.used]}</span>
                  </span>
                </span>
                <i aria-hidden="true">
                  <ArrowRight />
                </i>
              </button>
              <div className="row sectionHead">
                <h2>Cut plan</h2>
                <div className="group">
                  {!checking && (
                    <Voice
                      text={pending ? '' : [...a.lines, ...(audioNote ? [audioNote] : [])].join(' ')}
                      language={a.used}
                      cfg={config}
                      notify={notify}
                    />
                  )}
                  <button className="outline small" onClick={() => openEditor()}>
                    <Pencil />
                    Edit plan
                  </button>
                </div>
              </div>
            </>
          )}
          {step === 0 &&
            (visit ? (
              <div className="consultBtns">
                {answers([...a.lines, ...(audioNote ? [audioNote] : [])].join(' '), () =>
                  setModal('confirm'),
                )}
              </div>
            ) : (
              <div className="btns consultBtns">
                {!cut.id && (
                  <button className="primary fill" onClick={onSave}>
                    Save for the salon <Bookmark />
                  </button>
                )}
                <button className={(cut.id ? 'primary' : 'outline') + ' fill'} onClick={arrive}>
                  <Armchair />
                  I’m at the salon
                </button>
              </div>
            ))}
        </section>
        <div className="planLines">
          {a.lines.map((l, i) => (
            <button
              key={i}
              className={'planLine' + (visit && view === options[i] ? ' shown' : '')}
              data-tag={options[i]}
              onPointerEnter={(e) => e.pointerType !== 'touch' && point(options[i])}
              onPointerLeave={() => point(null)}
              onFocus={() => point(options[i])}
              onBlur={() => point(null)}
              onClick={() => (visit ? show(options[i]) : openEditor(options[i]))}
            >
              {visit && <PartIcon part={options[i]} value={plan[options[i]]} />}
              <span>
                <i aria-hidden="true">{i + 1}</i>
                {visit ? (
                  <b lang={a.used}>
                    {parts[i]}{' '}
                    {a.used !== english && <small lang={english}>{localParts(english)[i]}</small>}
                  </b>
                ) : (
                  labels[i]
                )}
              </span>
              <div>
                <strong lang={a.used}>{l}</strong>
                {different && <p lang={b.used}>{b.lines[i]}</p>}
              </div>
              <ChevronRight />
            </button>
          ))}
        </div>
        {plan.note && (
          <div className="note">
            <b>
              Extra instructions
              {!extra?.[language]?.note && !localHairNote(cut, language) && language !== english
                ? ' · Original English'
                : ''}
            </b>
            <p>{a.note}</p>
            {a.note !== b.note && <p>{b.note}</p>}
          </div>
        )}
      </div>
      {modal === 'more' && (
        <Dialog title="More" close={close}>
          <div className="moreMenu">
            {[
              [Pencil, 'Edit plan', () => openEditor()],
              [MapIcon, 'Monty’s cut map', () => setModal('map'), pending],
              [ImagePlus, 'Add a side or back photo', () => onExtra('extra')],
              [Images, 'Add a reference', () => onReference()],
              [Printer, 'Print or save PDF', () => setTimeout(() => window.print(), 60)],
              [ArrowLeft, cut.quick ? 'Choose another cut' : 'Back to preview', onBack],
            ].map(([Icon, label, action, off]) => (
              <button
                key={label}
                className="outline"
                disabled={off}
                onClick={() => {
                  close()
                  action()
                }}
              >
                <Icon />
                {label}
              </button>
            ))}
          </div>
          {choose('customer')}
        </Dialog>
      )}
      {modal === 'map' && (
        <CutMap
          {...{ plan, config, close, connect }}
          customer={b}
          barber={a}
          note={audioNote}
          edit={() => openEditor()}
        />
      )}
      {modal === 'edit' && <PlanEdit cut={cut} field={editField} apply={edit} close={close} />}
      {modal === 'talk' && (
        <Talk
          cut={cut}
          cfg={config}
          language={language}
          customer={person.customer}
          settings={() => {
            close()
            settings()
          }}
          manual={() => openEditor()}
          sample={!config.enabled && voices?.talk ? () => setModal('sample') : null}
          notify={notify}
          apply={edit}
          close={close}
        />
      )}
      {modal === 'sample' && voices?.talk && (
        <SampleTalk
          pack={voices}
          close={() => {
            close()
            leaveTour()
          }}
          begin={tour ? () => leaveTour(true) : null}
          apply={isSample ? edit : null}
          connect={() => {
            close()
            leaveTour()
            settings()
          }}
        />
      )}
      {modal === 'photo' && (
        <Dialog title={cut.style.name} close={close} large>
          <img className="bigPhoto" src={activeImg || cut.source} alt={cut.style.name} />
        </Dialog>
      )}
      {modal === 'confirm' && (
        <Confirm
          barber={a.used}
          customer={b.used}
          close={close}
          accept={() => {
            update({ step: 1 })
            close()
          }}
        />
      )}
    </main>
  )
}
/** Hair can't be put back, so each says yes once, in their own language. */
function Confirm({ close, accept, barber, customer }) {
  const [yes, setYes] = useState([])
  const say = (role) => {
    const next = [...new Set([...yes, role])]
    if (next.length === 2) return accept()
    play('tap')
    setYes(next)
  }
  return (
    <Dialog title="Both say yes" close={close}>
      <div className="agreeBtns">
        {[
          ['barber', barber, customer],
          ['customer', customer, barber],
        ].map(([role, first, second]) => (
          <button key={role} aria-pressed={yes.includes(role)} onClick={() => say(role)}>
            <i aria-hidden="true">{yes.includes(role) && <Check />}</i>
            <Both word={role} first={first} second={second} />
          </button>
        ))}
      </div>
      <p className="muted">
        The picture is a guide. Cut a little first, then check the length together.
      </p>
    </Dialog>
  )
}
