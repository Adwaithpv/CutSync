import React, { useEffect, useState, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { Plus, ArrowRight, Bookmark, Trash2, Download, ShieldCheck } from 'lucide-react'
import '@fontsource-variable/bricolage-grotesque'
import '@fontsource-variable/manrope'
import '@fontsource-variable/fraunces/full.css'
import '@fontsource-variable/fraunces/full-italic.css'
import './style.css'
import './responsive.css'
import { styles, customStyle, defaultFit, planFor, request, vault, download, nativeLangs } from './data'
import { demoHair, guidance, hairProfile } from './hair'
import { HairScan } from './HairScan'
import {
  Dialog,
  Info,
  Settings as SettingsModal,
  UploadBox,
  Compare,
  Recommendation,
  Fit,
} from './components'
import Barber from './Barber'
import ReferenceSheet, { ReferenceStrip } from './References'
import { parseSocial, sharedText } from './social'
import { GuideDialog, Heading } from './Monty'
import './studio.css'
import './motion.css'
import { steps, Header, PhotoStep, StyleStep, ChairStep, PreviewStep } from './Journey'
import { currentPreview, demo, renderPreview } from './preview'
import './journey.css'
import './hair.css'
import './scan.css'
import { Salon } from './Salon'
import { keepOffline, nextVisit } from './visit'
import './salon.css'
import './game.css'
import { asset, hosted } from './runtime'
// Monty needs a moment for the cut, even when the preview is ready at once.
const CUT_TIME = 2300
const watchCut = (signal) =>
  new Promise((done) => {
    const live = document.querySelector('.shopPhoto[data-renderer="live"]')
    if (!live || document.hidden || document.documentElement.dataset.motion === 'paused') return done()
    const id = setTimeout(done, CUT_TIME)
    signal.addEventListener('abort', () => (clearTimeout(id), done()))
  })
const emptyCut = () => ({ source: '', style: null })
function SavedStart({ go }) {
  return (
    <button className="outline" onClick={() => go('photo')}>
      <Plus />
      New cut
    </button>
  )
}
function Saved({ saved, go, open, remove }) {
  return (
    <main className="saved">
      <Heading title="Saved cuts">
        <SavedStart go={go} />
      </Heading>
      {!saved.length ? (
        <div className="empty">
          <div className="stack">
            {[styles[2], styles[3], styles[0]].map((s) => (
              <img key={s.id} src={s.small} alt="" />
            ))}
          </div>
          <h2>Keep the cuts you like</h2>
          <p>
            Choose a cut at home and save it. At the salon, open it here and show your barber the plan.
          </p>
          <button className="primary" onClick={() => go('photo')}>
            Open studio <ArrowRight />
          </button>
        </div>
      ) : (
        <>
          <p className="muted">
            Stored in this browser on this device. Clearing site data deletes these cuts.
          </p>
          <div className="savedGrid">
            {saved.map((s) => (
              <article key={s.id}>
                <button className="savedPic" onClick={() => open(s, s.quick ? 'barber' : 'preview')}>
                  <img src={s.finish || s.preview?.image || s.source} alt={s.title} />
                </button>
                <div className="row">
                  <div>
                    <h3>{s.title}</h3>
                    <small>
                      {new Date(s.saved).toLocaleDateString('en-IN', {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })}{' '}
                      · {s.step === 4 ? 'Completed' : s.style.name}
                    </small>
                  </div>
                  <button className="icon" aria-label={'Delete ' + s.title} onClick={() => remove(s)}>
                    <Trash2 />
                  </button>
                </div>
                <button className="outline wide" onClick={() => open(s, 'barber')}>
                  Open barber plan <ArrowRight />
                </button>
              </article>
            ))}
          </div>
        </>
      )}
    </main>
  )
}
function SaveDialog({ cut, save, close }) {
  const [name, set] = useState(cut.title || cut.style.name),
    [busy, b] = useState(false),
    [err, setErr] = useState('')
  const doSave = async (copy = false) => {
    b(true)
    try {
      await save(name.trim(), copy)
      close()
    } catch (e) {
      setErr(e.message)
    } finally {
      b(false)
    }
  }
  return (
    <Dialog title="Save this cut" close={close}>
      <div className="fitPreview">
        <img src={cut.finish || cut.preview?.image || cut.source} alt={cut.style.name} />
        <div>
          <h3>{cut.style.name}</h3>
          <p className="muted">
            Your photos, plan and progress will be saved in this browser on this device. Use the phone
            you’ll take to the salon.
          </p>
        </div>
      </div>
      <label className="field">
        Name
        <input
          maxLength={55}
          value={name}
          onChange={(e) => set(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !busy && name.trim()) doSave()
          }}
        />
      </label>
      {err && <Info>{err}</Info>}
      <div className="btns">
        {cut.id && (
          <button className="outline" disabled={!name.trim() || busy} onClick={() => doSave(true)}>
            Save a copy
          </button>
        )}
        <button className="primary fill" disabled={!name.trim() || busy} onClick={() => doSave()}>
          {cut.id ? 'Update cut' : 'Save cut'}
          <Bookmark />
        </button>
      </div>
    </Dialog>
  )
}
function App() {
  const [cut, setCut] = useState(emptyCut),
    [config, setConfig] = useState({ enabled: false, cloud: false, key: '', vision: hosted }),
    [page, setPage] = useState('photo'),
    [resume, setResume] = useState('photo'),
    [filters, setFilters] = useState('For you'),
    [modal, setModal] = useState(''),
    [person, setPerson] = useState({ customer: 'en-IN', barber: 'hi-IN' }),
    [toast, setToast] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setErr] = useState(''),
    [saved, setSaved] = useState([]),
    [victim, setVictim] = useState(null),
    [stats, setStats] = useState({})
  const tick = useRef(0),
    timer = useRef(null)
  const [picker, setPicker] = useState({})
  const [connecting, setConnecting] = useState(false)
  const [tour, setTour] = useState(false)
  function connect() {
    ping()
    setConnecting(true)
  }
  const refs = cut.references || []
  const profileChanged = Boolean(
    cut.preview &&
      cut.appliedHair &&
      Object.keys(cut.appliedHair).some((key) => cut.hair?.[key] !== cut.appliedHair[key]),
  )
  // A cut picked in the chair has no photo behind it, only the plan.
  const source = cut.quick ? '' : cut.source
  const unlocked = !source ? 0 : !cut.preview || profileChanged ? 1 : 3
  const locationId = useRef(crypto.randomUUID())
  const [pendingStyle, setPendingStyle] = useState(null)
  const controller = useRef(null)
  function showRefs(options = {}) {
    if (busy) return
    if (!options.existing && refs.length >= 6)
      return notify('You have six references. Remove one to add another.')
    setPicker(options)
    setErr('')
    setModal('ref')
  }
  function withItem(item) {
    return refs.some((r) => r.id === item.id)
      ? refs.map((r) => (r.id === item.id ? item : r))
      : [...refs, item]
  }
  function attach(item) {
    update({ references: withItem(item) })
    close()
    notify('Reference attached. Save your cut to keep it.')
  }
  function removeRef(item) {
    update({ references: refs.filter((r) => r.id !== item.id) })
    close()
    notify('Removed from the reference list. Your preview is unchanged.')
  }
  useEffect(() => {
    if (modal || ['saved', 'photo', 'chair'].includes(page)) return
    function paste(e) {
      if (
        document.querySelector('dialog[open]') ||
        e.target.closest?.('textarea,input,[contenteditable=true]')
      )
        return
      const f = e.clipboardData?.files?.[0]
      if (f && /^(image|video)\//.test(f.type)) {
        e.preventDefault()
        showRefs({ initialFile: f })
        return
      }
      const value = e.clipboardData?.getData('text/plain')
      if (value) {
        try {
          const social = parseSocial(sharedText(value))
          e.preventDefault()
          showRefs({ initialLink: social.url })
        } catch {}
      }
    }
    window.addEventListener('paste', paste)
    return () => window.removeEventListener('paste', paste)
  })
  function notify(t) {
    setToast(t)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setToast(''), 4700)
  }
  function update(patch) {
    setCut((c) => ({ ...c, ...patch }))
  }
  const close = () => {
    setModal('')
    setErr('')
  }
  // Keep just the step in history. Portraits and the Sarvam key stay out of URLs and history entries.
  function navigate(p, historyMode = history.state?.review ? 'replaceState' : 'pushState') {
    close()
    if (p === 'saved' && page !== 'saved') setResume(page)
    if (page !== p && historyMode) history[historyMode]({ cutSync: locationId.current, page: p }, '')
    setPage(p)
    window.scrollTo(0, 0)
    document.querySelector('.screenScroll')?.scrollTo(0, 0)
  }
  function go(p) {
    if (busy) return notify('Finish fitting the preview first.')
    if (!(p === 'barber' && cut.quick) && steps.findIndex(([id]) => id === p) > unlocked) return
    if (p === 'photo' && page === 'photo' && history.state?.review) return history.back()
    navigate(p)
  }
  function cancelFit() {
    tick.current++
    controller.current?.abort()
    setBusy(false)
    setPendingStyle(null)
    close()
  }
  useEffect(() => {
    history.replaceState({ cutSync: locationId.current, page: 'photo' }, '')
    history.scrollRestoration = 'manual'
  }, [])
  useEffect(() => {
    const back = (e) => {
      if (busy) cancelFit()
      setConnecting(false)
      const requested = e.state?.cutSync === locationId.current ? e.state.page : 'photo'
      const step = steps.findIndex(([id]) => id === requested)
      if (['saved', 'chair'].includes(requested) || (requested === 'barber' && cut.quick))
        return navigate(requested, null)
      navigate(steps[Math.max(0, Math.min(unlocked, step))][0], null)
    }
    window.addEventListener('popstate', back)
    return () => window.removeEventListener('popstate', back)
  })
  useEffect(() => {
    const heading = document.querySelector('main h1')
    if (!heading) return
    heading.tabIndex = -1
    heading.focus({ preventScroll: true })
  }, [page])
  function acceptPhoto(source, estimate, scan = false) {
    if (cut.quick || source !== cut.source) {
      const sample = source === demo
      setCut({
        source,
        style: null,
        shape: estimate?.shape,
        hair: hairProfile(sample ? demoHair : estimate?.hair),
        evidence: sample
          ? 'Sample profile. Change any detail to try a different starting point.'
          : estimate?.hair?.evidence,
      })
      setFilters('For you')
    }
    navigate('style')
    if (scan) setModal('scan')
  }
  function enterManually() {
    close()
    requestAnimationFrame(() => document.querySelector('.styleStep select[name="hair-length"]')?.focus())
  }
  function acceptScan(profile) {
    update(profile)
    setFilters('For you')
    close()
    window.scrollTo(0, 0)
    document.querySelector('.screenScroll')?.scrollTo(0, 0)
  }
  function changeHair(field, value) {
    if (busy) return
    // Preserve the active plan and its approvals until another cut is accepted.
    // An earlier plan becomes available again if the edits are undone.
    update({
      hair: { ...hairProfile(cut.hair), [field]: value },
      manual: [...new Set([...(cut.manual || []), field])],
      evidence: cut.scan
        ? 'Three views with your corrections.'
        : ['length', 'sides'].includes(field)
          ? ''
          : cut.evidence,
    })
    setFilters('For you')
  }
  function ping() {
    if (hosted) return
    fetch('/api/status')
      .then((r) => r.json())
      .then((d) => setConfig((c) => ({ ...c, ...d })))
      .catch(() => setConfig((c) => ({ ...c, issue: 'Unable to contact the studio server.' })))
  }
  function settings() {
    ping()
    setModal('settings')
  }
  useEffect(() => {
    if (config.vision || config.issue) return
    const check = setInterval(ping, 2500)
    return () => clearInterval(check)
  }, [config.vision, config.issue])
  useEffect(() => {
    ping()
    fetch(asset('previews/stats.json'))
      .then((r) => r.json())
      .then(setStats)
      .catch(() => {})
    vault('getAll')
      .then((rows) => setSaved(rows.sort((a, b) => b.saved - a.saved)))
      .catch((e) => notify(e.message))
  }, [])
  useEffect(() => {
    if (!config.enabled)
      setPerson((p) => ({
        customer: nativeLangs.includes(p.customer) ? p.customer : 'en-IN',
        barber: nativeLangs.includes(p.barber) ? p.barber : 'hi-IN',
      }))
  }, [config.enabled])
  const meta = cut.preview?.protectedPixels
    ? cut.preview
    : cut.preview?.image?.startsWith(asset('previews/'))
      ? stats[cut.style.id]
      : null
  function startCut(style, item, preference) {
    const advice = guidance(cut.hair, style, preference)
    return {
      source: cut.source,
      hair: cut.hair,
      appliedHair: cut.hair,
      manual: cut.manual,
      scan: cut.scan,
      appliedProfile: { hair: cut.hair, manual: cut.manual, scan: cut.scan, evidence: cut.evidence },
      evidence: cut.evidence,
      shape: cut.shape,
      advice,
      style,
      fit: defaultFit,
      step: 0,
      plan: advice.plan,
      references: item ? withItem(item) : refs,
    }
  }
  async function fit(style, { adjust, item } = {}) {
    const seq = ++tick.current
    controller.current?.abort()
    controller.current = new AbortController()
    const { signal } = controller.current
    if (!adjust && !item) setPendingStyle(style)
    setBusy(true)
    setErr('')
    const next = adjust ? { ...cut, fit: adjust } : startCut(style, item)
    try {
      if (item) {
        const estimate = await request('analyze', { source: item.image }, undefined, signal).catch(
          () => null,
        )
        if (signal.aborted) return
        const match = styles.find((s) => s.id === estimate?.closestStyle)
        next.style = {
          ...style,
          closestStyle: match?.id,
          detail: match
            ? 'Closest outline — ' +
              match.name +
              '. We used its cut plan as a starting point. Check the sides, fringe and back together.'
            : 'No clear match. Agree on the details in Edit plan using your reference.',
        }
        next.advice = guidance(next.hair, next.style)
        next.plan = next.advice.plan
      }
      const [preview] = await Promise.all([
        renderPreview(next.source, style, next.fit, signal, next.advice?.original),
        adjust || item ? null : watchCut(signal),
      ])
      if (seq !== tick.current) return
      setCut({ ...next, preview })
      navigate('preview')
    } catch (e) {
      if (seq === tick.current) setErr(e.message)
    } finally {
      if (seq === tick.current) {
        setBusy(false)
        setPendingStyle(null)
      }
    }
  }
  function choose(s, prepared, preference) {
    if (busy) return
    close()
    if (currentPreview(cut, s, preference)) return navigate('preview')
    if (prepared) {
      setCut({ ...startCut(s, null, preference), preview: prepared })
      return navigate('preview')
    }
    fit(s)
  }
  function photo(src) {
    const kind = modal
    close()
    if (kind !== 'extra' && kind !== 'finish') return
    update({ [kind]: src, ...(kind === 'extra' ? { step: 0 } : {}) })
    notify(
      kind === 'extra' ? 'Angle added to the plan.' : 'Finished photo added. Save your cut to keep it.',
    )
  }
  async function save(title, copy) {
    const item = {
      ...cut,
      person,
      id: copy || !cut.id ? crypto.randomUUID() : cut.id,
      title,
      saved: Date.now(),
    }
    await vault('put', item)
    navigator.storage?.persist?.().catch(() => {})
    setSaved((list) => [item, ...list.filter((r) => r.id !== item.id)])
    setCut(item)
    notify(
      item.step === 4
        ? 'Saved in this browser.'
        : 'Saved. Open CutSync on this device when you’re in the chair.',
    )
  }
  function open(item, p) {
    const hair = item.hair || hairProfile(item.source === demo ? demoHair : null)
    setCut({ ...item, hair, appliedHair: item.appliedHair || hair })
    setFilters('For you')
    if (item.person)
      setPerson(
        config.enabled
          ? item.person
          : {
              customer: nativeLangs.includes(item.person.customer) ? item.person.customer : 'en-IN',
              barber: nativeLangs.includes(item.person.barber) ? item.person.barber : 'hi-IN',
            },
      )
    navigate(p)
  }
  /** Picked in the chair, for a barber who is waiting. The picture is the cut
   * itself, and the plan is the usual one for it. */
  function pickInChair(style) {
    const hair = hairProfile(null)
    // Another pick before the first cut replaces the last one.
    const again = cut.quick && !cut.step
    arrive({
      ...emptyCut(),
      quick: true,
      id: again ? cut.id : undefined,
      source: style.src,
      hair,
      appliedHair: hair,
      style,
      plan: planFor(style),
      fit: defaultFit,
      preview: { image: style.src, original: true },
      references: again ? cut.references : [],
    })
  }
  /** In the chair. From here on every step is stored, because phones lock and
   * browsers drop pages that wait in the background. */
  async function arrive(item) {
    const next = {
      ...item,
      id: item.id || crypto.randomUUID(),
      title: item.title || item.style.name,
      visit: item.visit || Date.now(),
      step: item.step || 0,
    }
    if (item === cut) {
      setCut(next)
      window.scrollTo(0, 0)
      document.querySelector('.screenScroll')?.scrollTo(0, 0)
    } else open(next, 'barber')
    navigator.storage?.persist?.().catch(() => {})
    if (!item.visit) notify('Your progress is saved on this device. You can lock the phone.')
  }
  useEffect(() => {
    if (!cut.visit || !cut.id || page !== 'barber') return
    const item = { ...cut, person, saved: Date.now() }
    vault('put', item)
      .then(() => setSaved((list) => [item, ...list.filter((r) => r.id !== item.id)]))
      .catch((e) => notify(e.message))
  }, [cut, person, page])
  async function remove() {
    try {
      await vault('delete', victim.id)
      setSaved((old) => old.filter((d) => d.id !== victim.id))
      if (cut.id === victim.id) {
        setCut(emptyCut())
        setResume('photo')
      }
      setVictim(null)
      close()
      notify('Cut deleted.')
    } catch (e) {
      setErr(e.message)
    }
  }
  /** One tap to the chair, with the sample photo and cut, to hear two people
   * agree in two languages. Nothing is stored. */
  function hearTalk(talk) {
    const style = styles.find((s) => s.id === talk.style)
    const hair = hairProfile(demoHair)
    const advice = guidance(hair, style)
    setCut({
      ...emptyCut(),
      source: demo,
      hair,
      appliedHair: hair,
      style,
      advice,
      plan: advice.plan,
      fit: defaultFit,
      step: 0,
      preview: { image: asset('previews/' + style.id + '.png') },
      visit: Date.now(),
    })
    setPerson({ barber: talk.barber, customer: talk.customer })
    setTour(true)
    navigate('barber')
  }
  const actions = {
    onPhoto: () => go('photo'),
    onFit: () => setModal('fit'),
    onExpand: () => setModal('expand'),
  }
  const strip = (
    <ReferenceStrip refs={refs} inspect={(existing) => showRefs({ existing })} add={() => showRefs()} />
  )
  return (
    <>
      <Header {...{ page, go, settings, saved, config, unlocked, busy, resume, cut }} />
      <Salon
        {...{ notify, busy, pendingStyle }}
        page={page === 'chair' ? 'style' : page}
        cut={
          page === 'chair'
            ? { ...emptyCut(), source: 'chair' }
            : page === 'photo'
              ? { ...cut, source }
              : cut
        }
        saved={saved.length}
        onAlbum={() => go('saved')}
      >
        {page === 'photo' && (
          <PhotoStep
            source={source}
            chair={() => go('chair')}
            accept={acceptPhoto}
            resume={() => go('style')}
            waiting={nextVisit(saved)}
            arrive={arrive}
            hearTalk={hearTalk}
          />
        )}
        {page === 'style' && (
          <StyleStep
            {...{ cut, choose, filters, setFilters, strip, changeHair }}
            scan={() => setModal('scan')}
            undoHair={
              profileChanged
                ? () =>
                    update(
                      cut.appliedProfile || {
                        hair: cut.appliedHair,
                        manual: [],
                        evidence: '',
                        scan: null,
                      },
                    )
                : null
            }
            onPhoto={actions.onPhoto}
            suggest={() => setModal('suggest')}
            upload={() => showRefs()}
          />
        )}
        {page === 'chair' && (
          <ChairStep
            language={person.barber}
            setLanguage={(barber) => setPerson({ ...person, barber })}
            choose={pickInChair}
            chosen={cut.quick && cut.style.id}
          />
        )}
        {page === 'preview' && (
          <PreviewStep {...{ cut, go, actions, strip }} show={setModal} loading={busy} />
        )}
        {busy && pendingStyle && (
          <section className="cutting dialogue" role="status" aria-label="Fitting your cut">
            <span className="namePlate">Monty</span>
            <img alt="" src={pendingStyle.src} />
            <div>
              <h2>{pendingStyle.name}, coming up</h2>
              <p>Hold still for a moment. I’m preparing your preview.</p>
              <i className="cutProgress" aria-hidden="true" />
            </div>
            <button className="outline" onClick={cancelFit}>
              Cancel
            </button>
          </section>
        )}
        {page === 'barber' && (
          <Barber
            {...{ cut, update, config, notify, person, setPerson, settings, connect }}
            tour={tour}
            leaveTour={(fresh) => {
              setTour(false)
              if (!fresh) return
              setCut(emptyCut())
              navigate('photo')
            }}
            arrive={() => arrive(cut)}
            onBack={() => go(cut.quick ? 'chair' : 'preview')}
            onSave={() => setModal('save')}
            onExtra={setModal}
            onReference={showRefs}
          />
        )}
        {page === 'saved' && (
          <Saved
            {...{ saved, go, open }}
            remove={(s) => {
              setVictim(s)
              setModal('delete')
            }}
          />
        )}
      </Salon>
      {modal === 'guide' && (
        <GuideDialog
          {...{ cut, config, close }}
          settings={() => {
            ping()
            setModal('guideSettings')
          }}
          plan={() => go('barber')}
        />
      )}
      {modal === 'guideSettings' && (
        <SettingsModal {...{ config, setConfig, notify }} close={() => setModal('guide')} />
      )}
      {['extra', 'finish'].includes(modal) && <UploadBox kind={modal} close={close} onPhoto={photo} />}
      {modal === 'ref' && (
        <ReferenceSheet
          {...picker}
          close={close}
          fitting={busy}
          fitError={error}
          clearError={() => setErr('')}
          attach={attach}
          remove={removeRef}
          tryOn={
            cut.quick
              ? null
              : async (item) => {
                  await fit({ ...customStyle, src: item.image }, { item })
                }
          }
        />
      )}
      {modal === 'expand' && (
        <Dialog title={cut.style.name} close={close} large>
          <Compare cut={cut} expanded />
        </Dialog>
      )}
      {modal === 'scan' && (
        <HairScan {...{ cut, config, close }} apply={acceptScan} manual={enterManually} />
      )}
      {modal === 'suggest' && (
        <Recommendation {...{ cut, config, choose, close, connect, changeHair }} />
      )}
      {connecting && (
        <SettingsModal {...{ config, setConfig, notify }} close={() => setConnecting(false)} />
      )}
      {modal === 'settings' && <SettingsModal {...{ close, config, setConfig, notify }} />}
      {modal === 'fit' && (
        <Fit
          {...{ cut, error }}
          close={busy ? cancelFit : close}
          apply={(adjust) => fit(cut.style, { adjust })}
          loading={busy}
        />
      )}
      {modal === 'save' && <SaveDialog {...{ cut, save, close }} />}
      {modal === 'protection' && (
        <Dialog title="Face protection" close={close}>
          <div className="privacy">
            <ShieldCheck />
            <div>
              <b>
                {meta
                  ? meta.changedProtected + ' pixels changed in the protected area'
                  : 'Local hair transfer'}
              </b>
              <p>
                {meta
                  ? 'Checked ' +
                    meta.protectedPixels.toLocaleString() +
                    ' protected pixels against the source portrait.'
                  : 'CutSync compares the exported preview with the source portrait.'}
              </p>
            </div>
          </div>
          <p>
            We use face landmarks and a hair mask to fit the reference to your head, then restore the
            central face from your original studio photo. The hairline, forehead, ears and background can
            change.
          </p>
          <p className="muted">
            This is an approximate photo composite. Very different angles and cuts that reveal hidden
            skin may look less natural. For best results, face the camera against a plain wall.
          </p>
          {meta?.notes?.map((n) => (
            <p className="muted" key={n}>
              {n}
            </p>
          ))}
          {cut.preview?.mask && (
            <>
              <button
                className="outline"
                onClick={() => download(cut.preview.mask, 'protected-region.png')}
              >
                <Download />
                Download protection mask
              </button>
              <p className="muted">White marks the area checked for identical pixels.</p>
            </>
          )}
        </Dialog>
      )}
      {modal === 'delete' && (
        <Dialog title="Delete saved cut?" close={close}>
          <p>This removes “{victim.title}” and its photos from this browser.</p>
          {error && <Info>{error}</Info>}
          <div className="btns">
            <button className="outline" onClick={close}>
              Cancel
            </button>
            <button className="primary fill" onClick={remove}>
              Delete cut
              <Trash2 />
            </button>
          </div>
        </Dialog>
      )}
      {error && !modal && (
        <Dialog title="Couldn’t fit the photo" close={close}>
          <Info>{error}</Info>
          <p>
            Choose another style or try a clear, front-facing photo with the entire hairline visible.
          </p>
          <div className="btns">
            <button className="outline" onClick={() => go('photo')}>
              Change photo
            </button>
            <button className="primary fill" onClick={() => go('style')}>
              Back to styles
            </button>
          </div>
        </Dialog>
      )}
      {toast && (
        <div className="toast" role="status" onClick={() => setToast('')}>
          {toast}
        </div>
      )}
    </>
  )
}
keepOffline()
createRoot(document.getElementById('root')).render(<App />)
