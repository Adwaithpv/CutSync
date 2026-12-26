import React, { useState, useEffect, useRef } from 'react'
import {
  X,
  ArrowRight,
  Check,
  Upload,
  Camera,
  SlidersHorizontal,
  ShieldCheck,
  Download,
  Expand,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  LoaderCircle,
  ArrowUpRight,
  AlertCircle,
  Lock,
} from 'lucide-react'
import { styles, resize, prepare, request, picks, inline, loadImage, download, defaultFit } from './data'

export function Dialog({ title, close, children, large = false }) {
  const ref = useRef(null)
  useEffect(() => {
    const d = ref.current
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className={large ? 'large' : ''}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="dialogInner">
        <header>
          <h2>{title}</h2>
          <button aria-label="Close" className="icon" onClick={close}>
            <X />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  )
}
export function Info({ children }) {
  return (
    <p className="error" role="alert">
      <AlertCircle size={18} />
      {children}
    </p>
  )
}
export function Settings({ close, config, setConfig, notify }) {
  const [api, setApi] = useState(config.key),
    [enabled, setEnabled] = useState(config.enabled)
  const [error, setError] = useState('')
  function apply(e) {
    e.preventDefault()
    if (enabled && !config.cloud && !api.trim()) return setError('Enter a Sarvam API key first.')
    if (api.trim() && !/^[\x21-\x7e]+$/.test(api.trim()))
      return setError('Check the key for spaces or special characters.')
    setConfig((p) => ({ ...p, key: enabled ? api.trim() : '', enabled }))
    close()
    notify(enabled ? 'Sarvam enabled for this tab.' : 'Using local processing only.')
  }
  return (
    <Dialog title="Studio settings" close={close}>
      <div className="privacy">
        <ShieldCheck />
        <div>
          <b>{config.vision ? 'Photo engine ready' : 'Local photo engine'}</b>
          <p>
            {config.vision
              ? 'Hair transfer runs on this computer. Saved cuts stay in this browser.'
              : config.issue || 'Checking the connection to the local worker…'}
          </p>
        </div>
      </div>
      <form onSubmit={apply}>
        <label className="row switchLabel">
          Use Sarvam AI{' '}
          <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
        </label>
        <p className="muted">
          When enabled, your consultation text, recordings and requested translations go to Sarvam. Photo
          analysis asks separately before sending a portrait. API usage may cost credits.
        </p>
        {enabled && (
          <>
            <label className="field">
              Sarvam API key
              <input
                type="password"
                autoComplete="off"
                value={api}
                onChange={(e) => setApi(e.target.value)}
                placeholder={config.cloud ? 'Server key configured' : 'Enter key for this tab'}
              />
            </label>
            <p className="muted">
              Your key stays in memory until you close or refresh this tab.{' '}
              <a href="https://dashboard.sarvam.ai/" target="_blank" rel="noreferrer">
                Get a key <ArrowUpRight size={13} />
              </a>
            </p>
          </>
        )}
        {error && <Info>{error}</Info>}
        <button className="primary wide">
          Save settings <Check />
        </button>
      </form>
    </Dialog>
  )
}
export function CameraView({ onPhoto, onExit }) {
  const ref = useRef(null),
    [err, setErr] = useState(''),
    [ready, setReady] = useState(false)
  useEffect(() => {
    let gone = false,
      stream
    navigator.mediaDevices
      ?.getUserMedia({
        audio: false,
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 1280 } },
      })
      .then((s) => {
        if (gone) return s.getTracks().forEach((t) => t.stop())
        stream = s
        ref.current.srcObject = s
      })
      .catch(() => setErr('Camera unavailable. Allow camera access or choose a file.'))
    if (!navigator.mediaDevices) setErr('Camera unavailable. Choose a photo instead.')
    return () => {
      gone = true
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [])
  return (
    <>
      <video ref={ref} autoPlay muted playsInline className="cam" onLoadedData={() => setReady(true)} />
      {err && <Info>{err}</Info>}
      <div className="btns">
        <button className="outline" onClick={onExit}>
          Back
        </button>
        <button
          className="primary fill"
          disabled={!ready}
          onClick={() => onPhoto(resize(ref.current, 1280))}
        >
          <Camera />
          Capture
        </button>
      </div>
    </>
  )
}
export function UploadBox({ kind, close, onPhoto, onOnly }) {
  const [camera, setCamera] = useState(false),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  const input = useRef(null),
    selfie = kind === 'source',
    refOnly = kind === 'extra'
  async function pick(file) {
    if (!file) return
    setBusy(true)
    try {
      onPhoto(await prepare(file))
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog title={selfie ? 'Your photo' : refOnly ? 'Add an angle' : 'Reference photo'} close={close}>
      <p className="muted intro">
        {refOnly
          ? 'Add a side or back view to show the barber. This will not change your preview.'
          : 'Use a well-lit, front-facing photo of one person. Keep the entire hairline and both ears in the frame.'}
      </p>
      {camera ? (
        <CameraView onPhoto={onPhoto} onExit={() => setCamera(false)} />
      ) : (
        <>
          <input
            ref={input}
            type="file"
            hidden
            accept="image/png,image/webp,image/jpeg"
            onChange={(e) => {
              pick(e.target.files[0])
              e.target.value = ''
            }}
          />
          <button
            className="drop"
            disabled={busy}
            onClick={() => input.current.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault()
              pick(e.dataTransfer.files[0])
            }}
          >
            <Upload />
            <strong>{busy ? 'Preparing photo…' : 'Choose a photo or drop it here'}</strong>
            <span>JPG, PNG or WebP up to 24 MB</span>
          </button>
          {error && <Info>{error}</Info>}
          <div className="btns">
            <button className="outline fill" onClick={() => setCamera(true)}>
              <Camera />
              Use camera
            </button>
            {selfie && (
              <button className="outline fill" onClick={() => onPhoto(styles.at(-1).src)}>
                Use sample
              </button>
            )}
          </div>
          {onOnly && (
            <button className="textBtn" onClick={onOnly}>
              Have a side or back view? Add it to the plan <ArrowRight />
            </button>
          )}
        </>
      )}
      <p className="smallNote">
        <Lock size={15} />
        Only use photos you have permission to share. Photos are prepared locally at up to 1280 px.
      </p>
    </Dialog>
  )
}
export function Compare({ cut, onPhoto, onExpand, loading, expanded = false, onFit }) {
  const [pos, setPos] = useState(46),
    ref = useRef(null)
  const result = cut.preview?.image
  const left = result ? pos : 100
  function move(e) {
    const box = ref.current.getBoundingClientRect()
    setPos(Math.min(100, Math.max(0, ((e.clientX - box.x) / box.width) * 100)))
  }
  return (
    <div ref={ref} className={'compare ' + (expanded ? 'expanded' : '')} style={{ '--cut': left + '%' }}>
      <img
        draggable="false"
        src={result || cut.source}
        className="after"
        alt={result ? 'Haircut preview' : 'Starting portrait'}
      />
      {result && (
        <>
          <img draggable="false" className="before" src={cut.source} alt="Original portrait" />
          <div className="separator">
            <span>
              <ChevronLeft />
              <ChevronRight />
            </span>
          </div>
          <div
            className="splitter"
            role="slider"
            tabIndex={0}
            aria-label="Compare original with haircut"
            aria-valuenow={Math.round(pos)}
            aria-valuemin={0}
            aria-valuemax={100}
            onPointerDown={(e) => {
              if (e.button !== 0) return
              e.currentTarget.setPointerCapture(e.pointerId)
              move(e)
            }}
            onPointerMove={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) move(e)
            }}
            onKeyDown={(e) => {
              if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) {
                e.preventDefault()
                setPos(
                  e.key === 'Home'
                    ? 0
                    : e.key === 'End'
                      ? 100
                      : Math.min(100, Math.max(0, pos + (e.key === 'ArrowLeft' ? -5 : 5))),
                )
              }
            }}
          />
        </>
      )}
      <div className="photoLabels">
        <span style={{ opacity: left > 14 ? 1 : 0 }}>{result ? 'Before' : 'Original'}</span>
        {result && <span style={{ opacity: left < 86 ? 1 : 0 }}>After</span>}
      </div>
      {!expanded && (
        <div className="imageActions">
          <button onClick={onPhoto} className="photoUpload">
            <Camera />
            Change photo
          </button>
          <div className="group">
            <button className="whiteIcon" title="Adjust fit" aria-label="Adjust fit" onClick={onFit}>
              <SlidersHorizontal />
            </button>
            <button
              className="whiteIcon"
              title="Download preview"
              aria-label="Download preview"
              disabled={!result}
              onClick={() => download(result, 'CutSync-' + cut.style.id + '.png')}
            >
              <Download />
            </button>
            <button
              className="whiteIcon"
              title="Full screen"
              aria-label="Full screen"
              onClick={onExpand}
            >
              <Expand />
            </button>
          </div>
        </div>
      )}
      {loading && (
        <div className="busy">
          <span>
            <LoaderCircle className="spin" />
            Fitting your cut…
          </span>
        </div>
      )}
    </div>
  )
}
export function Fit({ cut, close, apply, loading, error }) {
  const [f, set] = useState(cut.fit)
  return (
    <Dialog title="Adjust fit" close={close}>
      <div className="fitPreview">
        <img src={cut.preview?.image || cut.source} alt="Current preview" />
        <div>
          <h3>{cut.style.name}</h3>
          <p className="muted">
            Adjust where the reference hair sits on your photo, then apply to see the result.
          </p>
        </div>
      </div>
      {['scale', 'dx', 'dy'].map((k, i) => (
        <label key={k} className="fitRow">
          <span>{['Hair size', 'Left / right', 'Up / down'][i]}</span>
          <input
            type="range"
            min={i === 0 ? 0.7 : -0.2}
            max={i === 0 ? 1.3 : 0.2}
            step=".01"
            value={f[k]}
            onChange={(e) => set({ ...f, [k]: Number(e.target.value) })}
          />
          <b>{Math.round(f[k] * 100)}%</b>
        </label>
      ))}
      <label className="row switchLabel">
        Keep my hair colour
        <input
          type="checkbox"
          checked={f.keepColor}
          onChange={(e) => set({ ...f, keepColor: e.target.checked })}
        />
      </label>
      {error && <Info>{error}</Info>}
      <div className="btns">
        <button className="outline" onClick={() => set(defaultFit)}>
          <RotateCcw />
          Reset
        </button>
        <button className="primary fill" disabled={loading} onClick={() => apply(f)}>
          {loading ? 'Fitting…' : 'Apply changes'}
          <Check />
        </button>
      </div>
    </Dialog>
  )
}
export function Recommendation({ cut, config, close, choose }) {
  const [pref, setPref] = useState('Surprise me'),
    [result, setResult] = useState(null),
    [busy, setBusy] = useState(false),
    [err, setErr] = useState(''),
    [cloud, setCloud] = useState(false)
  const rec = result && styles.find((s) => s.name === result.style)
  async function go() {
    setBusy(true)
    setErr('')
    try {
      const source = await inline(cut.source)
      if (cloud) {
        const small = async (src) => resize(await loadImage(src), 800, 'image/jpeg')
        setResult(
          await request(
            'recommend',
            {
              source: await small(source),
              reference: cut.style.id === 'custom' ? await small(cut.style.src) : undefined,
              preference: pref,
              styles: styles.map((s) => s.name),
            },
            config.key,
          ),
        )
      } else {
        const { shape } = await request('analyze', { source })
        setResult(picks(shape, pref))
      }
    } catch (e) {
      setErr(e.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog title="Find my style" close={close}>
      {!result ? (
        <>
          <div className="fitPreview">
            <img src={cut.source} alt="Portrait to analyse" />
            <div>
              <h3>{cut.source.startsWith('/') ? 'Sample model' : 'Your portrait'}</h3>
              <p className="muted">
                {cloud
                  ? 'Sarvam will consider your visible hair texture, face shape and preferences.'
                  : 'Get a starting suggestion from a local face-shape estimate and your styling preference.'}
              </p>
            </div>
          </div>
          <h4>What matters most?</h4>
          <div className="pills">
            {['Surprise me', 'Low upkeep', 'More volume', 'Keep it long'].map((p) => (
              <button className={p === pref ? 'on' : ''} key={p} onClick={() => setPref(p)}>
                {p}
              </button>
            ))}
          </div>
          {config.enabled && (
            <label className="row switchLabel">
              Send photo{cut.style.id === 'custom' ? 's' : ''} to Sarvam for analysis
              <input type="checkbox" checked={cloud} onChange={(e) => setCloud(e.target.checked)} />
            </label>
          )}
          {err && <Info>{err}</Info>}
          <button className="primary wide" disabled={busy} onClick={go}>
            <Sparkles />
            {busy ? 'Analysing…' : 'Suggest a style'}
          </button>
        </>
      ) : (
        <>
          <div className="fitPreview">
            <img src={rec?.src} alt="Suggested haircut" />
            <div>
              <h3>{result.style}</h3>
              <p className="muted">{result.reason}</p>
            </div>
          </div>
          <div className="pills">
            <span>{result.shape} · estimate</span>
            {result.texture && <span>{result.texture}</span>}
          </div>
          {result.observations?.map((s, i) => (
            <p className="muted" key={i}>
              {s}
            </p>
          ))}
          <div className="btns">
            <button className="outline" onClick={() => setResult(null)}>
              Back
            </button>
            <button className="primary fill" onClick={() => choose(rec)}>
              Try this cut <ArrowRight />
            </button>
          </div>
        </>
      )}
    </Dialog>
  )
}
