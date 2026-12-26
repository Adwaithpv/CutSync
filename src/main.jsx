import React, { useEffect, useState, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Scissors,
  ScanFace,
  ShieldCheck,
  Plus,
  ArrowUpRight,
  ArrowRight,
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Upload,
  ImagePlus,
  Sparkles,
  Settings,
  Trash2,
  Info as Help,
  Download,
  Save,
} from 'lucide-react'
import '@fontsource-variable/bricolage-grotesque'
import '@fontsource-variable/manrope'
import './style.css'
import './responsive.css'
import {
  styles,
  customStyle,
  defaultFit,
  planFor,
  inline,
  request,
  vault,
  download,
  nativeLangs,
} from './data'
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
const demo = styles.at(-1).src
const sample = (style) => ({
  source: demo,
  style,
  fit: defaultFit,
  preview: { image: '/previews/' + style.id + '.png' },
  plan: planFor(style),
  step: 0,
})
const navs = [
  ['studio', ScanFace, 'Try-on studio'],
  ['barber', Scissors, 'Barber mode'],
  ['saved', Bookmark, 'Saved cuts'],
]
function Header({ page, go, settings, saved, config }) {
  return (
    <div className="navWrap">
      <div className="navIn">
        <button onClick={() => go('studio')} className="brand">
          <img src="/pole.svg" alt="" />
          CutSync
        </button>
        <nav>
          {navs.map(([id, Icon, label]) => (
            <button
              key={id}
              onClick={() => go(id)}
              className={page === id ? 'current' : ''}
              aria-current={page === id ? 'page' : undefined}
            >
              <Icon />
              {label}
              {id === 'saved' && saved.length > 0 && <small>{saved.length}</small>}
            </button>
          ))}
        </nav>
        <div className="topR">
          <button className="connect" onClick={settings}>
            <span className={config.enabled ? 'activeDot' : ''} />
            {config.enabled ? 'Sarvam enabled' : 'Connect Sarvam'}
          </button>
          <button className="settings" onClick={settings} title="Studio settings" aria-label="Settings">
            <Settings />
          </button>
        </div>
      </div>
    </div>
  )
}
function Heading({ title, children }) {
  return (
    <div className="headline">
      <h1>
        {title}
        <span>.</span>
      </h1>
      {children}
    </div>
  )
}
function Library({ cut, choose, upload, all }) {
  const [index, set] = useState(styles.findIndex((s) => s.id === cut.style.id) > 5 ? 1 : 0)
  useEffect(() => {
    set(styles.findIndex((s) => s.id === cut.style.id) > 5 ? 1 : 0)
  }, [cut.style.id])
  return (
    <div className="library">
      <div className="libraryHead">
        <h2>Style library</h2>
        <button className="textBtn" onClick={all}>
          View all 12 <ArrowUpRight />
        </button>
      </div>
      <div className="tileGrid">
        {styles.slice(index * 6, index * 6 + 6).map((s) => (
          <Tile key={s.id} style={s} choose={choose} active={cut.style.id === s.id} />
        ))}
      </div>
      <div className="pager">
        <div className="pageMarks">
          {[0, 1].map((i) => (
            <button
              key={i}
              aria-label={'Show styles ' + (i === 0 ? '1 to 6' : '7 to 12')}
              className={i === index ? 'on' : ''}
              onClick={() => set(i)}
            />
          ))}
        </div>
        <button
          className="pageArrow"
          title="Previous styles"
          aria-label="Previous styles"
          onClick={() => set(1 - index)}
        >
          <ChevronLeft />
        </button>
        <button
          title="Next styles"
          className="pageArrow"
          aria-label="Next styles"
          onClick={() => set(1 - index)}
        >
          <ChevronRight />
        </button>
      </div>
      <button className={'uploadTile ' + (cut.style.id === 'custom' ? 'isCustom' : '')} onClick={upload}>
        {cut.style.id === 'custom' ? (
          <img src={cut.style.src} alt="Your reference" />
        ) : (
          <span className="upIcon">
            <ImagePlus />
          </span>
        )}
        <div>
          <strong>Add a reference</strong>
          <small>Pinterest · Instagram Reels · Photos &amp; videos</small>
        </div>
        <ChevronRight />
      </button>
    </div>
  )
}
function Tile({ style: s, choose, active }) {
  return (
    <button
      className={'tile ' + (active ? 'selected' : '')}
      onClick={() => choose(s)}
      aria-pressed={active}
    >
      <span>
        <img src={s.src} draggable="false" alt="" />
        {active && (
          <i>
            <Check />
          </i>
        )}
      </span>
      <strong>{s.name}</strong>
    </button>
  )
}
function AllStyles({ choose, close, cut }) {
  const [filter, set] = useState('All')
  return (
    <Dialog large title="Style library" close={close}>
      <div className="pills filters">
        {['All', 'Short', 'Medium', 'Long'].map((f) => (
          <button key={f} className={filter === f ? 'on' : ''} onClick={() => set(f)}>
            {f}
          </button>
        ))}
      </div>
      <div className="tileGrid all">
        {styles
          .filter((s) => filter === 'All' || s.length === filter)
          .map((s) => (
            <Tile key={s.id} style={s} choose={choose} active={s.id === cut.style.id} />
          ))}
      </div>
    </Dialog>
  )
}
function Saved({ saved, go, open, remove }) {
  return (
    <main className="saved">
      <Heading title="Saved cuts">
        <button className="outline" onClick={() => go('studio')}>
          <Plus />
          Try a style
        </button>
      </Heading>
      {!saved.length ? (
        <div className="empty">
          <div className="stack">
            {[styles[2], styles[3], styles[0]].map((s) => (
              <img key={s.id} src={s.src} alt="" />
            ))}
          </div>
          <h2>Keep the cuts you like</h2>
          <p>
            Save a look from the studio to bring its photos and haircut plan back to your next visit.
          </p>
          <button className="primary" onClick={() => go('studio')}>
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
                <button className="savedPic" onClick={() => open(s, 'studio')}>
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
            Your photos, plan and progress will be saved in this browser on this device.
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
  const [cut, setCut] = useState(() => sample(styles[0])),
    [config, setConfig] = useState({ enabled: false, cloud: false, key: '', vision: false }),
    [page, setPage] = useState('studio'),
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
  const refs = cut.references || []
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
    if (modal || page === 'saved') return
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
  function go(p) {
    if (busy) return notify('Finish fitting the preview first.')
    close()
    setPage(p)
    window.scrollTo(0, 0)
  }
  function ping() {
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
    fetch('/previews/stats.json')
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
  const sameSource = cut.source === demo
  const meta = cut.preview?.protectedPixels
    ? cut.preview
    : cut.preview?.image?.startsWith('/previews/')
      ? stats[cut.style.id]
      : null
  async function fit(
    style = cut.style,
    source = cut.source,
    adjust = defaultFit,
    preserve = false,
    item,
  ) {
    const seq = ++tick.current
    setBusy(true)
    setErr('')
    const next = preserve
      ? { ...cut, fit: adjust }
      : {
          source,
          style,
          fit: adjust,
          step: 0,
          plan: planFor(style),
          references: item ? withItem(item) : refs,
        }
    try {
      let preview
      if (
        source === demo &&
        style.id !== 'custom' &&
        JSON.stringify(adjust) === JSON.stringify(defaultFit)
      ) {
        preview = sample(style).preview
        await loadPreview(preview.image)
      } else {
        const [src, ref] = await Promise.all([inline(source), inline(style.src)])
        const [result, estimate] = await Promise.all([
          request('transfer', { source: src, reference: ref, ...adjust }),
          style.id === 'custom' && !preserve
            ? request('analyze', { source: ref }).catch(() => null)
            : null,
        ])
        preview = result
        if (style.id === 'custom' && !preserve) {
          const match = styles.find((s) => s.id === estimate?.closestStyle)
          next.plan = planFor(match || customStyle)
          next.style = {
            ...style,
            detail: match
              ? 'Closest outline — ' +
                match.name +
                '. We used its cut plan as a starting point. Check the sides, fringe and back together.'
              : 'No clear match. Agree on the details in Edit plan using your reference.',
          }
        }
        if (preview.changedProtected !== 0) throw Error('Face check failed. Try a different photo.')
      }
      if (seq !== tick.current) return
      setCut({ ...next, preview })
      close()
      if (item && window.innerWidth <= 760)
        document.querySelector('.stage')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    } catch (e) {
      if (seq === tick.current) setErr(e.message)
    } finally {
      if (seq === tick.current) setBusy(false)
    }
  }
  function choose(s) {
    close()
    if (s.id === cut.style.id && s.src === cut.style.src && !busy) return
    fit(s)
    if (window.innerWidth <= 760)
      document.querySelector('.stage')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  function photo(src) {
    const kind = modal
    close()
    if (kind === 'extra' || kind === 'finish') {
      update({ [kind]: src, ...(kind === 'extra' ? { step: 0 } : {}) })
      notify(
        kind === 'extra'
          ? 'Angle added to the plan.'
          : 'Finished photo added. Save your cut to keep it.',
      )
      return
    }
    fit(cut.style, src)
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
    setSaved((list) => [item, ...list.filter((r) => r.id !== item.id)])
    setCut(item)
    notify('Saved in this browser.')
  }
  function open(item, p) {
    setCut(item)
    if (item.person)
      setPerson(
        config.enabled
          ? item.person
          : {
              customer: nativeLangs.includes(item.person.customer) ? item.person.customer : 'en-IN',
              barber: nativeLangs.includes(item.person.barber) ? item.person.barber : 'hi-IN',
            },
      )
    go(p)
  }
  async function remove() {
    try {
      await vault('delete', victim.id)
      setSaved((old) => old.filter((d) => d.id !== victim.id))
      if (cut.id === victim.id) setCut(sample(styles[0]))
      setVictim(null)
      close()
      notify('Cut deleted.')
    } catch (e) {
      setErr(e.message)
    }
  }
  const actions = {
    onPhoto: () => setModal('source'),
    onFit: () => setModal('fit'),
    onExpand: () => setModal('expand'),
  }
  return (
    <>
      <Header {...{ page, go, settings, saved, config }} />
      {page === 'studio' && (
        <main className="studio">
          <Heading title="Find your cut">
            <button className="suggest" onClick={() => setModal('suggest')}>
              <Sparkles />
              Find my style
            </button>
          </Heading>
          <div className="studioGrid">
            <div className="stage">
              <Compare cut={cut} {...actions} loading={busy} />
              <div className="underPic">
                <button onClick={() => setModal('protection')}>
                  <ShieldCheck />
                  Face protection <Help />
                </button>
                <span>{sameSource ? 'Sample model' : 'Your photo'}</span>
              </div>
              <ReferenceStrip
                refs={refs}
                inspect={(existing) => showRefs({ existing })}
                add={() => showRefs()}
              />
            </div>
            <div className="selection">
              <Library
                cut={cut}
                choose={choose}
                all={() => setModal('library')}
                upload={() => showRefs()}
              />
              <div className="selectionActions">
                <div className="btns">
                  <button className="primary fill" disabled={busy} onClick={() => go('barber')}>
                    Create barber plan
                    <ArrowRight />
                  </button>
                  <button
                    className="saveIcon"
                    title="Save cut"
                    aria-label="Save cut"
                    disabled={busy}
                    onClick={() => setModal('save')}
                  >
                    <Bookmark fill={cut.id ? 'currentColor' : 'none'} />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </main>
      )}
      {page === 'barber' && (
        <Barber
          {...{ cut, update, config, notify, person, setPerson, settings }}
          onBack={() => go('studio')}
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
      {modal === 'library' && <AllStyles {...{ cut, choose, close }} />}
      {['source', 'extra', 'finish'].includes(modal) && (
        <UploadBox kind={modal} close={close} onPhoto={photo} />
      )}
      {modal === 'ref' && (
        <ReferenceSheet
          {...picker}
          close={close}
          fitting={busy}
          fitError={error}
          clearError={() => setErr('')}
          attach={attach}
          remove={removeRef}
          tryOn={async (item) => {
            await fit({ ...customStyle, src: item.image }, cut.source, defaultFit, false, item)
          }}
        />
      )}
      {modal === 'expand' && (
        <Dialog title={cut.style.name} close={close} large>
          <Compare cut={cut} expanded />
        </Dialog>
      )}
      {modal === 'suggest' && <Recommendation {...{ cut, config, choose, close }} />}
      {modal === 'settings' && <SettingsModal {...{ close, config, setConfig, notify }} />}
      {modal === 'fit' && (
        <Fit
          {...{ cut, close, error }}
          apply={(a) => fit(cut.style, cut.source, a, true)}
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
            Try a clear, front-facing portrait with the full hairline visible. Your last successful
            preview is still here.
          </p>
          <button className="primary wide" onClick={close}>
            Back to studio
          </button>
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
async function loadPreview(url) {
  const img = new Image()
  img.src = url
  await img.decode()
}
createRoot(document.getElementById('root')).render(<App />)
