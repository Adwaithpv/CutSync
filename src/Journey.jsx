import React, { useEffect, useRef, useState } from 'react'
import {
  Armchair,
  ArrowLeft,
  ArrowRight,
  AudioLines,
  Bookmark,
  Camera,
  Check,
  ChevronRight,
  ImagePlus,
  Images,
  Info as Help,
  LoaderCircle,
  LockKeyhole,
  Settings,
  ShieldCheck,
  Sun,
  ScanFace,
  UserRoundCheck,
} from 'lucide-react'
import { Compare, Info } from './components'
import { Heading, Monty } from './Monty'
import { MontyActor } from './MontyActor'
import { SelfieCamera } from './SelfieCamera'
import { MotionSwitch, SoundSwitch } from './Salon'
import { useProp, useStage } from './shop/stage'
import { styles, prepare, request, fields, langs, nativeLangs } from './data'
import { demo } from './preview'
import { HairProfile } from './HairProfile'
import { assess, shortlist } from './hair'
import { usePack } from './recorded'
import { asset, hosted } from './runtime'

export const steps = [
  ['photo', 'Photo'],
  ['style', 'Style'],
  ['preview', 'Preview'],
  ['barber', 'Barber plan'],
]

export function Header({ page, go, settings, saved, config, unlocked, busy, resume, cut }) {
  const atSalon = page === 'chair' || (page === 'barber' && !!cut.visit)
  const stage = page === 'chair' || !cut.step ? 0 : cut.step < 4 ? 1 : 2
  const current = steps.findIndex(([id]) => id === page)
  return (
    <header className="navWrap flowHeader">
      <div className="flowBar">
        <button
          onClick={() => go(page === 'saved' ? resume : 'photo')}
          className="brand"
          aria-label="CutSync"
        >
          <img src={asset('pole.svg')} alt="" />
          CutSync
        </button>
        {page !== 'saved' && (
          <nav className="progressRail" aria-label="Haircut steps" hidden={atSalon}>
            {steps.map(([id, label], i) => (
              <React.Fragment key={id}>
                {i > 0 && <i className={i <= current ? 'traced' : ''} aria-hidden="true" />}
                <button
                  aria-label={label}
                  aria-current={page === id ? 'step' : undefined}
                  className={i < current ? 'complete' : ''}
                  disabled={i > unlocked || busy}
                  onClick={() => go(id)}
                >
                  <span aria-hidden="true">{i < current ? <Check /> : i + 1}</span>
                  {label}
                </button>
              </React.Fragment>
            ))}
          </nav>
        )}
        {atSalon && (
          <ol className="progressRail salonRail" aria-label="At the salon">
            {['Show barber', 'Cut', 'Finish'].map((label, i) => (
              <React.Fragment key={label}>
                {i > 0 && <i className={i <= stage ? 'traced' : ''} aria-hidden="true" />}
                <li
                  className={i < stage ? 'complete' : ''}
                  aria-current={i === stage ? 'step' : undefined}
                >
                  <span aria-hidden="true">{i < stage ? <Check /> : i + 1}</span>
                  {label}
                </li>
              </React.Fragment>
            ))}
          </ol>
        )}
        <div className="barTools">
          <SoundSwitch />
          <MotionSwitch />
          {page === 'saved' ? (
            <button className="savedAccess" onClick={() => go(resume)}>
              <ArrowLeft />
              Back to studio
            </button>
          ) : (
            <button aria-label="Saved cuts" className="savedAccess" onClick={() => go('saved')}>
              <Bookmark fill={saved.length ? 'currentColor' : 'none'} />
              <span>Saved cuts</span>
              {saved.length > 0 && <small>{saved.length}</small>}
            </button>
          )}
          <button
            className="settings"
            onClick={settings}
            title={config.enabled ? 'Sarvam enabled · Settings' : 'Settings · Connect Sarvam'}
            aria-label="Settings"
          >
            <Settings />
            {config.enabled && <i />}
          </button>
        </div>
      </div>
    </header>
  )
}

function PhotoReview({ image, confirm, cancel, busy, error, camera, upload, captured, previous }) {
  const [scanning, setScanning] = useState(false)
  function proceed(scan) {
    setScanning(scan)
    confirm(scan)
  }
  return (
    <section className="reviewFrame">
      <div className="photoProof" data-anchor="mirror">
        <img src={image} alt="Photo to use for the try-on" />
        <button className="outline" onClick={captured ? camera : upload} disabled={busy}>
          {captured ? (
            <>
              <Camera /> Retake photo
            </>
          ) : (
            <>
              <Images /> Choose another
            </>
          )}
        </button>
      </div>
      <div className="reviewCopy ticket">
        <Heading title="Check your photo" />
        <p>
          {hosted
            ? 'Your first scan downloads the photo models. Your photo stays on this device.'
            : 'Start with a clear front view.'}
        </p>
        <ul className="photoChecks">
          <li>
            <UserRoundCheck />
            Only you are in the picture.
          </li>
          <li>
            <ScanFace />
            You’re facing forward with all your hair in frame.
          </li>
          <li>
            <Sun />
            Your face is well lit and easy to see.
          </li>
        </ul>
        {error && <Info>{error}</Info>}
        {previous && !error && (
          <p className="muted">Using a new photo starts a fresh cut. Your saved cuts stay here.</p>
        )}
        <button
          className="scanStart"
          type="button"
          aria-label="Scan my hair"
          disabled={busy}
          onClick={() => proceed(true)}
        >
          <ScanFace />
          <span>
            <strong>Scan my hair</strong>
            <small>Add side and top views. Monty estimates length, texture and coverage.</small>
          </span>
          {busy && scanning ? (
            <LoaderCircle className="spin" aria-label="Checking photo" />
          ) : (
            <ArrowRight />
          )}
        </button>
        <div className="btns">
          <button className="outline" onClick={cancel}>
            Cancel
          </button>
          <button className="outline fill manualPhoto" onClick={() => proceed(false)} disabled={busy}>
            {busy && !scanning ? (
              <>
                <LoaderCircle className="spin" />
                Checking photo…
              </>
            ) : (
              <>
                Enter manually <ArrowRight />
              </>
            )}
          </button>
        </div>
      </div>
    </section>
  )
}

export function PhotoStep({ source, accept, resume, waiting, arrive, chair, hearTalk }) {
  const talk = usePack()?.talk
  const [image, setImage] = useState('')
  const [captured, setCaptured] = useState(false)
  const [error, setError] = useState('')
  const [camera, setCamera] = useState(false)
  const [busy, setBusy] = useState(false)
  const [drag, setDrag] = useState(false)
  const input = useRef(null)
  const turn = useRef(0)
  const analysis = useRef(null)
  function reset() {
    turn.current++
    analysis.current?.abort()
    setImage('')
    setError('')
    setBusy(false)
  }
  function upload() {
    setCamera(false)
    input.current.click()
  }
  function shoot() {
    setError('')
    setCamera(true)
  }
  function review(src, selfie) {
    if (!history.state?.review) history.pushState({ ...history.state, review: true }, '')
    setCamera(false)
    setImage(src)
    setError('')
    setCaptured(selfie)
    window.scrollTo(0, 0)
    document.querySelector('.screenScroll')?.scrollTo(0, 0)
  }
  async function read(file) {
    if (!file || busy) return
    const seq = ++turn.current
    setBusy(true)
    setError('')
    try {
      const src = await prepare(file)
      if (seq === turn.current) review(src, false)
    } catch (e) {
      if (seq === turn.current) setError(e.message)
    } finally {
      if (seq === turn.current) setBusy(false)
    }
  }
  async function confirm(scan) {
    const seq = ++turn.current
    analysis.current = new AbortController()
    setBusy(true)
    setError('')
    try {
      const estimate = await request('analyze', { source: image }, undefined, analysis.current.signal)
      if (seq === turn.current) accept(image, estimate, scan)
    } catch (e) {
      if (seq === turn.current) setError(e.message)
    } finally {
      if (seq === turn.current) setBusy(false)
    }
  }
  useStage({ reviewing: !!image })
  useProp('camera', () => !busy && !image && shoot())
  useEffect(() => {
    window.addEventListener('popstate', reset)
    return () => {
      window.removeEventListener('popstate', reset)
      turn.current++
      analysis.current?.abort()
    }
  }, [])
  useEffect(() => {
    function paste(e) {
      if (document.querySelector('dialog[open]') || !e.clipboardData.files.length) return
      e.preventDefault()
      read(e.clipboardData.files[0])
    }
    window.addEventListener('paste', paste)
    return () => window.removeEventListener('paste', paste)
  })
  return (
    <main
      className={'flowPage photoStep' + (drag ? ' dropping' : '')}
      onDragOver={(e) => {
        e.preventDefault()
        if (!busy) setDrag(true)
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setDrag(false)
      }}
      onDrop={(e) => {
        e.preventDefault()
        setDrag(false)
        read(e.dataTransfer.files[0])
      }}
    >
      <input
        hidden
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        aria-label="Choose portrait"
        onChange={(e) => {
          read(e.currentTarget.files[0])
          e.currentTarget.value = ''
        }}
      />
      {image ? (
        <PhotoReview
          {...{ image, confirm, busy, error, captured, upload }}
          previous={source && source !== image}
          cancel={() => (history.state?.review ? history.back() : reset())}
          camera={shoot}
        />
      ) : (
        <section className="welcome">
          <div className="welcomeCopy dialogue">
            <span className="namePlate">Monty</span>
            <Heading title={source ? 'Change your photo' : waiting ? 'Welcome back' : 'Take a seat'} />
            <p className="lead">
              {source
                ? 'Choose a new portrait to start a fresh cut, or keep the one you’re using.'
                : waiting
                  ? 'At the salon now? Open your cut and show your barber. You can also plan a new one.'
                  : 'Pick a cut and your barber sees it, and hears it, in their own language.'}
            </p>
            {!source && waiting && (
              <button
                className="visitTicket"
                aria-label={'Open ' + waiting.title + ' at the salon'}
                onClick={() => arrive(waiting)}
                disabled={busy}
              >
                <img src={waiting.preview?.image || waiting.source} alt="" />
                <span>
                  <small>{waiting.visit ? 'Carry on at the salon' : 'I’m at the salon'}</small>
                  <strong>{waiting.title}</strong>
                </span>
                <ArrowRight />
              </button>
            )}
            {source && (
              <button className="keepPhoto" onClick={resume} disabled={busy}>
                <img src={source} alt="" />
                <span>Keep {source === demo ? 'the sample photo' : 'my current photo'}</span>
                <ArrowRight />
              </button>
            )}
            {!source && !waiting && (
              <button className="visitTicket chairNow" onClick={chair} disabled={busy}>
                <i aria-hidden="true">
                  <Armchair />
                </i>
                <span>
                  <strong>I’m in the chair now</strong>
                  <small>Pick a cut and show your barber</small>
                </span>
                <ArrowRight />
              </button>
            )}
            <div className="photoChoices">
              {!source && !waiting && <p className="orPlan">Or plan ahead on your own photo</p>}
              <button
                className={source || waiting ? 'outline' : 'primary'}
                disabled={busy}
                onClick={shoot}
              >
                <Camera />
                Take a photo
              </button>
              <button className="outline" disabled={busy} onClick={upload}>
                {busy ? (
                  <>
                    <LoaderCircle className="spin" />
                    Preparing…
                  </>
                ) : (
                  <>
                    <ImagePlus /> Upload photo
                  </>
                )}
              </button>
            </div>
            {error && <Info>{error}</Info>}
            <div className="samples">
              {!source && waiting && (
                <button className="trySample" onClick={chair} disabled={busy}>
                  <Armchair />
                  Pick a new cut in the chair <ArrowRight />
                </button>
              )}
              {source !== demo && (
                <button
                  className="trySample"
                  aria-label="Use sample"
                  onClick={() => accept(demo)}
                  disabled={busy}
                >
                  <img src={asset('styles/small/model.webp')} alt="" />
                  Use sample photo <ArrowRight />
                </button>
              )}
              {!source && talk && (
                <button className="trySample" onClick={() => hearTalk(talk)} disabled={busy}>
                  <AudioLines />
                  Hear a sample talk <ArrowRight />
                </button>
              )}
            </div>
            <p className="photoPrivate">
              <LockKeyhole />
              Your photo stays on this device unless you share it.
            </p>
          </div>
        </section>
      )}
      {drag && (
        <div className="dropCurtain">
          <ImagePlus />
          Drop your portrait here
        </div>
      )}
      {camera && (
        <SelfieCamera
          close={() => setCamera(false)}
          upload={upload}
          onPhoto={(src) => review(src, true)}
        />
      )}
    </main>
  )
}

function StyleTile({ style, selected, choose, fit, point }) {
  return (
    <button
      data-anchor={'style:' + style.id}
      onPointerEnter={(e) => e.pointerType !== 'touch' && point(style)}
      onPointerLeave={() => point(null)}
      onFocus={() => point(style)}
      onBlur={() => point(null)}
      className={'tile' + (selected ? ' selected' : '')}
      onClick={() => choose(style)}
      aria-label={style.name}
      aria-description={fit.ready ? fit.label : fit.label + '. ' + fit.reason}
      title={fit.ready ? style.detail : fit.reason}
      aria-pressed={selected}
    >
      <span>
        <img src={style.small} alt="" draggable={false} />
        {selected && (
          <i>
            <Check />
          </i>
        )}
      </span>
      <strong>{style.name}</strong>
      {!fit.ready && <small className="hairBadge">{fit.label}</small>}
    </button>
  )
}

export function StyleStep({
  cut,
  choose,
  suggest,
  upload,
  onPhoto,
  filters,
  setFilters,
  strip,
  changeHair,
  scan,
  undoHair,
}) {
  const matches = shortlist(cut.hair, 'Surprise me', cut.shape)
  const now = filters === 'For you'
  const list = now ? matches : styles.filter((s) => filters === 'All' || s.length === filters)
  const [pointed, point] = useState(null)
  useStage({ list: list.map((s) => s.id), hover: pointed })
  return (
    <main className="flowPage styleStep">
      <section className="dialogue">
        <span className="namePlate">Monty</span>
        <Heading title="Pick a style">
          <button className="changeSource" onClick={onPhoto}>
            <img src={cut.source} alt="" />
            Change photo
          </button>
        </Heading>
        {undoHair ? (
          <div role="status" className="hairDraft">
            Choose a cut to update your previous plan.
            <button className="textBtn" onClick={undoHair}>
              Undo hair changes
            </button>
          </div>
        ) : (
          <p className="line">
            {pointed
              ? pointed.detail
              : 'Point at a picture to try it on the customer in the chair. Choose it and I’ll fit it to your photo.'}
          </p>
        )}
        <div className="stylePaths">
          <button className="montyPick" aria-label="Find my style" onClick={suggest}>
            <MontyActor quiet />
            <span>
              <strong>Find my style</strong>
              <small>What can I get today?</small>
            </span>
            <ChevronRight />
          </button>
          <button className="bringIn" aria-label="Add a reference" onClick={upload}>
            <span className="miniPrints" aria-hidden="true">
              <i />
              <img src={asset('styles/small/waves.webp')} alt="" />
              <ImagePlus />
            </span>
            <span>
              <strong>Add a reference</strong>
              <small>Pinterest, Reels, photos or videos</small>
            </span>
            <ChevronRight />
          </button>
        </div>
        {strip}
      </section>
      <div className="wallBoard">
        <div className="galleryHead" data-anchor="board">
          <h2>{now ? 'Cuts for today' : 'Style library'}</h2>
          <div role="group" aria-label="Filter by hair length">
            {['For you', 'All', 'Short', 'Medium', 'Long'].map((label) => (
              <button key={label} aria-pressed={label === filters} onClick={() => setFilters(label)}>
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="looks" role="group" aria-label="Choose a style to preview">
          {list.map((s) => (
            <StyleTile
              key={s.id}
              style={s}
              selected={cut.style?.id === s.id}
              choose={choose}
              point={point}
              fit={assess(cut.hair, s)}
            />
          ))}
        </div>
        {!now && (
          <p className="hairLibrary">
            Labelled styles are inspiration. Their plans explain what to keep or grow first.
          </p>
        )}
        {now && list.length < 4 && (
          <div className="hairLimit" role="status">
            <h3>
              {!list.length
                ? 'Check the front first'
                : cut.hair.length === 'buzz'
                  ? 'Keep the top growing'
                  : 'Working with your length'}
            </h3>
            <p>
              {!list.length
                ? 'Choose your top length in “Your hair today”. You can still browse all styles for inspiration.'
                : cut.hair.length === 'buzz'
                  ? 'A tidy-up is possible now. Let the front grow until you can sweep it across before trying a lifted style.'
                  : cut.hair.length === 'short'
                    ? 'The longer looks need more length at the front. Keep the top if you want a fringe or a quiff later.'
                    : 'The other looks need a different length, texture or coverage. Check your hair details to refine the list.'}
            </p>
            <button className="textBtn" onClick={() => setFilters('All')}>
              Explore other looks <ArrowRight size={16} />
            </button>
          </div>
        )}
      </div>
      <HairProfile {...{ cut, changeHair, scan }} />
    </main>
  )
}

/** Already in the chair: the barber's language, one tap on a cut, and the phone
 * can be passed across. No photo is needed, since the barber sees the hair. */
export function ChairStep({ language, setLanguage, choose, chosen }) {
  const [length, setLength] = useState('All')
  const [pointed, point] = useState(null)
  const list = styles.filter((s) => length === 'All' || s.length === length)
  useStage({ list: list.map((s) => s.id), hover: pointed })
  return (
    <main className="flowPage styleStep chairStep">
      <section className="dialogue">
        <span className="namePlate">Monty</span>
        <Heading title="Show your barber" />
        <fieldset className="speaks">
          <legend>What does your barber speak?</legend>
          {nativeLangs.map((lang) => (
            <label key={lang}>
              <input
                type="radio"
                name="barber-language"
                value={lang}
                checked={language === lang}
                onChange={() => setLanguage(lang)}
              />
              <span lang={lang}>{langs[lang]}</span>
            </label>
          ))}
        </fieldset>
      </section>
      <div className="wallBoard">
        <div className="galleryHead" data-anchor="board">
          <h2>Tap the cut you want</h2>
          <div role="group" aria-label="Filter by hair length">
            {['All', 'Short', 'Medium', 'Long'].map((label) => (
              <button key={label} aria-pressed={label === length} onClick={() => setLength(label)}>
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="looks" role="group" aria-label="Choose a cut to show">
          {list.map((s) => (
            <StyleTile
              key={s.id}
              style={s}
              selected={chosen === s.id}
              choose={choose}
              point={point}
              fit={{ ready: true, label: s.detail }}
            />
          ))}
        </div>
      </div>
    </main>
  )
}

export function PreviewStep({ cut, go, actions, show, strip, loading }) {
  const { plan } = cut
  return (
    <main className="flowPage previewStep">
      <div className="previewLayout">
        <div className="compareStage" data-anchor="mirror">
          <Compare cut={cut} {...actions} loading={loading} />
          <div className="underPic">
            {!cut.preview?.original && (
              <button onClick={() => show('protection')}>
                <ShieldCheck />
                Face protection <Help />
              </button>
            )}
            <span>{cut.source === demo ? 'Sample photo' : 'Your photo'}</span>
          </div>
        </div>
        <section className="dialogue">
          <span className="namePlate">Monty</span>
          <Heading
            title={
              cut.advice?.ready === false
                ? 'Goal preview'
                : cut.preview?.original
                  ? 'Your plan'
                  : 'Your preview'
            }
          >
            <button className="outline changeStyle" onClick={() => go('style')}>
              <ArrowLeft />
              Change style
            </button>
          </Heading>
          <Monty cut={cut} loading={loading} onOpen={() => show('guide')} />
          <div className="decision">
            <button className="primary fill" disabled={loading} onClick={() => go('barber')}>
              Create barber plan <ArrowRight />
            </button>
            <button
              className="saveIcon"
              aria-label="Save cut"
              title="Save cut"
              onClick={() => show('save')}
              disabled={loading}
            >
              <Bookmark fill={cut.id ? 'currentColor' : 'none'} />
            </button>
          </div>
        </section>
        <section className="previewInfo ticket">
          {cut.advice && (!cut.advice.ready || cut.advice.original) && (
            <section className="hairNotice">
              <b>{cut.advice.ready ? 'Today’s plan' : cut.advice.label + ' · Goal preview'}</b>
              <p>{cut.advice.reason}</p>
              {cut.advice.original &&
                cut.appliedHair?.density === 'unknown' &&
                cut.appliedHair.length !== 'buzz' && (
                  <p>Confirm your coverage in Style to preview a different cut.</p>
                )}
              {!cut.advice.ready && (
                <p>Use this picture for inspiration. Today’s plan keeps the length.</p>
              )}
            </section>
          )}
          <div className="previewSummary">
            <h2>{cut.advice?.ready === false ? 'Today’s tidy-up' : 'Cut details'}</h2>
            <dl>
              {['top', 'sides', 'fringe', 'neck'].map((k) => (
                <div key={k}>
                  <dt>{fields[k][0]}</dt>
                  <dd>
                    {fields[k][1][plan[k]]}
                    {k === 'sides' ? ' · ' + fields.skin[1][plan.skin] : ''}
                  </dd>
                </div>
              ))}
            </dl>
            <p>
              {cut.style.id === 'custom'
                ? 'These are starting suggestions for your reference. Review them with your barber.'
                : 'You can edit these details in your barber plan.'}
            </p>
          </div>
          {strip}
        </section>
      </div>
    </main>
  )
}
