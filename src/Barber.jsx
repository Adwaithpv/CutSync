import React, { useState, useRef, useEffect } from 'react'
import {
  ArrowRight,
  Check,
  ArrowLeft,
  Bookmark,
  Languages,
  MessageCircle,
  Volume2,
  Mic,
  Square,
  X,
  Printer,
  Camera,
  ImagePlus,
  CheckCheck,
  LoaderCircle,
  ChevronRight,
  Pencil,
} from 'lucide-react'
import { fields, langs, nativeLangs, readFile, request } from './data'
import { localLines, localChecks, localConsult, detectConflict } from './plan'
import { Dialog, Info } from './components'
import { ReferenceStrip } from './References'

const labels = ['Top', 'Sides', 'Skin fade', 'Fringe', 'Neckline']
const options = Object.keys(fields)
const english = 'en-IN'
function PlanEdit({ cut, apply, close }) {
  const [draft, set] = useState(cut.plan)
  const reason = detectConflict(cut.plan, draft)
  const bad = draft.sides === 'natural' && draft.skin
  return (
    <Dialog title="Edit haircut plan" close={close}>
      <p className="muted intro">
        Agree on exact lengths together before cutting. Changes restart the checkpoints.
      </p>
      {options.map((k) => (
        <div className="editField" key={k}>
          <h4>{fields[k][0]}</h4>
          <div className="pills">
            {Object.entries(fields[k][1]).map(([value, label]) => (
              <button
                key={value}
                className={String(draft[k]) === value ? 'on' : ''}
                onClick={() => set({ ...draft, [k]: k === 'skin' ? value === 'true' : value })}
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
function Voice({ text, language, cfg, notify }) {
  const [state, set] = useState(''),
    audio = useRef(null),
    id = useRef(0)
  const clear = () => {
    id.current++
    if (audio.current) {
      audio.current.pause()
      audio.current = null
    }
    window.speechSynthesis?.cancel()
    set('')
  }
  useEffect(() => clear, [text, language])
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
        a.onended = clear
        await a.play()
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
        u.onend = () => set('')
        u.onerror = (e) => {
          set('')
          if (!['interrupted', 'canceled'].includes(e.error))
            notify('Playback unavailable for this language.')
        }
        set('playing')
        synth.speak(u)
      }
    } catch (e) {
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
function Talk({ cut, language, customer, cfg, close, apply, notify, settings, manual }) {
  const [role, setRole] = useState('barber'),
    [text, setText] = useState(''),
    [busy, setBusy] = useState(false),
    [err, error] = useState(''),
    [recording, setRecording] = useState(false),
    [answer, setAnswer] = useState(null)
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
          translation = (await request('translate', { text, from, to }, cfg.key)).text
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
  update,
  onBack,
  onSave,
  onExtra,
  onReference,
  config,
  notify,
  settings,
  person,
  setPerson,
}) {
  const [modal, setModal] = useState(''),
    [active, setActive] = useState('preview'),
    [pending, setPending] = useState(false),
    [extra, setExtra] = useState(null),
    [error, setError] = useState('')
  const { plan, step } = cut,
    language = person.barber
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
        setActive(cut[k] ? k : 'preview')
        last.current[k] = cut[k]
      }
  }, [cut.extra, cut.finish])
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
    const needs = wants.filter((l) => !nativeLangs.includes(l) || (plan.note && l !== english))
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
      note: available?.note || plan.note,
      used,
    }
  }
  const a = pack(language),
    b = pack(person.customer),
    different = a.used !== b.used
  const choose = (role) => (
    <label className="lang">
      <span>{role === 'barber' ? 'Barber' : 'Customer'}</span>
      <select value={person[role]} onChange={(e) => setPerson({ ...person, [role]: e.target.value })}>
        {Object.entries(langs).map(([k, v]) => (
          <option key={k} value={k} disabled={!config.enabled && !nativeLangs.includes(k)}>
            {v}
            {!config.enabled && !nativeLangs.includes(k) ? ' · Sarvam' : ''}
          </option>
        ))}
      </select>
    </label>
  )
  const checkpoints = ['Sides', 'Fringe', 'Finish']
  return (
    <main className="barber">
      <div className="headline">
        <h1>
          Barber mode<span>.</span>
        </h1>
        <div className="group">
          <button className="outline" onClick={onBack}>
            <ArrowLeft />
            Studio
          </button>
          <button className="outline" onClick={onSave}>
            <Bookmark />
            Save cut
          </button>
        </div>
      </div>
      <div className="barberGrid">
        <div className="barberVisual">
          <button className="cardPhoto" aria-label="Enlarge haircut" onClick={() => setModal('photo')}>
            <img alt="Haircut to show barber" src={activeImg || cut.source} />
            <span>
              {active === 'extra'
                ? 'Extra angle'
                : active === 'finish'
                  ? 'Finished cut'
                  : active === 'preview' && !cut.preview
                    ? 'Original'
                    : active}
            </span>
          </button>
          <div className="thumbs">
            {['preview', 'reference', 'original', 'extra', 'finish'].map((k) => {
              const src = {
                preview: cut.preview?.image,
                reference: cut.style.src,
                original: cut.source,
                extra: cut.extra,
                finish: cut.finish,
              }[k]
              if (!src) return null
              return (
                <button key={k} className={active === k ? 'on' : ''} onClick={() => setActive(k)}>
                  <img src={src} alt={k} />
                </button>
              )
            })}
            <button onClick={() => onExtra('extra')} title="Add or replace side or back view">
              <ImagePlus />
              Angle
            </button>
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
          <h2>{cut.style.name}</h2>
          <p className="muted">
            {cut.style.detail} This preview is approximate. Confirm the details with your barber.
          </p>
          {cut.references?.length ? (
            <ReferenceStrip
              refs={cut.references}
              inspect={(existing) => onReference({ existing })}
              add={() => onReference()}
            />
          ) : (
            <button className="textBtn addBoard" onClick={() => onReference()}>
              <ImagePlus />
              Add a Pinterest or Instagram reference
            </button>
          )}
          <button className="outline wide print" onClick={() => window.print()}>
            <Printer />
            Print or save PDF
          </button>
        </div>
        <div className="sheet">
          <div className="languages">
            {choose('customer')}
            <Languages />
            {choose('barber')}
          </div>
          {pending && <p>Translating…</p>}
          {error && <Info>{error}</Info>}
          <div className="row sectionHead">
            <h2>Cut plan</h2>
            <div className="group">
              <Voice
                text={[
                  ...a.lines,
                  ...(extra?.[language]?.note || language === english ? [a.note] : []),
                ].join(' ')}
                language={a.used}
                cfg={config}
                notify={notify}
              />
              <button className="outline small" onClick={() => setModal('edit')}>
                <Pencil />
                Edit plan
              </button>
            </div>
          </div>
          <div className="planLines">
            {a.lines.map((l, i) => (
              <button key={i} className="planLine" onClick={() => setModal('edit')}>
                <span>{labels[i]}</span>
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
                {!extra?.[language]?.note && language !== english ? ' · Original English' : ''}
              </b>
              <p>{a.note}</p>
              {a.note !== b.note && <p>{b.note}</p>}
            </div>
          )}
          {step === 0 && (
            <div className="btns consultBtns">
              <button className="outline fill" onClick={() => setModal('talk')}>
                <MessageCircle />
                Discuss a change
              </button>
              <button className="primary fill" disabled={pending} onClick={() => setModal('confirm')}>
                Agree on cut <CheckCheck />
              </button>
            </div>
          )}
          {step > 0 && step <= 3 && (
            <div className="checkPanel">
              <div className="row">
                <b>
                  {step} of 3 · {checkpoints[step - 1]}
                </b>
                <Voice text={a.checks[step - 1]} language={a.used} cfg={config} notify={notify} />
              </div>
              <h3>{a.checks[step - 1]}</h3>
              {different && <p>{b.checks[step - 1]}</p>}
              <div className="btns">
                <button className="outline" onClick={() => setModal('talk')}>
                  Discuss
                </button>
                <button className="primary fill" onClick={() => update({ step: step + 1 })}>
                  Both confirm <Check />
                </button>
              </div>
            </div>
          )}
          {step === 4 && (
            <div className="checkPanel">
              <h3>
                <CheckCheck /> All three checks completed
              </h3>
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
            </div>
          )}
          {step > 0 && (
            <button className="textBtn" onClick={() => update({ step: step - 1 })}>
              <ArrowLeft />
              Back one step
            </button>
          )}
        </div>
      </div>
      {modal === 'edit' && <PlanEdit cut={cut} apply={edit} close={close} />}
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
          manual={() => setModal('edit')}
          notify={notify}
          apply={edit}
          close={close}
        />
      )}
      {modal === 'photo' && (
        <Dialog title={cut.style.name} close={close} large>
          <img className="bigPhoto" src={activeImg || cut.source} alt={cut.style.name} />
        </Dialog>
      )}
      {modal === 'confirm' && (
        <Confirm
          close={close}
          accept={() => {
            update({ step: 1 })
            close()
            setTimeout(
              () =>
                document
                  .querySelector('.checkPanel')
                  ?.scrollIntoView({ block: 'center', behavior: 'smooth' }),
              100,
            )
          }}
        />
      )}
    </main>
  )
}
function Confirm({ close, accept }) {
  const [a, toggleA] = useState(false),
    [b, toggleB] = useState(false)
  return (
    <Dialog title="Ready to start?" close={close}>
      <p className="muted">
        Show each other the shortest length and where the fade should end. Confirm the plan together.
      </p>
      <label className="consent">
        <input type="checkbox" checked={a} onChange={(e) => toggleA(e.target.checked)} />
        Customer approves the plan.
      </label>
      <label className="consent">
        <input type="checkbox" checked={b} onChange={(e) => toggleB(e.target.checked)} />
        Barber confirms it is achievable.
      </label>
      <button disabled={!a || !b} className="primary wide" onClick={accept}>
        Start checkpoints
        <ArrowRight />
      </button>
    </Dialog>
  )
}
