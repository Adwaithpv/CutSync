import React, { useEffect, useRef, useState } from 'react'
import { asset } from './runtime'
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  Images,
  LoaderCircle,
  LockKeyhole,
  ScanLine,
} from 'lucide-react'
import { Dialog, Info } from './components'
import { SelfieCamera } from './SelfieCamera'
import { MontyActor } from './MontyActor'
import { HairFields } from './HairProfile'
import { prepare, request, loadImage, resize } from './data'
import { demo } from './preview'
import { readScan, reviewScan, reviewTip } from './scan'

const angles = {
  source: { name: 'Front' },
  side: {
    name: 'Side',
    example: asset('angles/side.jpg'),
    title: 'Turn to either side',
    hint: 'Keep your hair dry and loose. Show one ear, your temple and the back of your head.',
  },
  crown: {
    name: 'Top',
    example: asset('angles/crown.jpg'),
    title: 'Tilt your head forward',
    hint: 'Face the floor so the camera sees your crown and hairline. Use soft, even light.',
  },
}
async function forScan(url) {
  const img = await loadImage(url)
  if (Math.min(img.naturalHeight, img.naturalWidth) < 160) throw Error('Choose a larger, clearer photo.')
  return resize(img, 1024, 'image/jpeg')
}

function PhotoStrip({ source, photos, active, setActive, locked, demoMode }) {
  return (
    <div className="scanStrip" aria-label="Hair photos">
      {Object.entries(angles).map(([key, spec], i) => {
        const photo = key === 'source' ? source : photos[key]
        const change = key !== 'source' && !locked && !demoMode
        const content = (
          <>
            <img
              src={photo || spec.example}
              alt={photo ? spec.name + ' view' : spec.name + ' example'}
            />
            <span className="angleLabel">
              {photo ? <Check size={14} strokeWidth={3} /> : i + 1} {spec.name}
            </span>
            {!photo && <small>Example</small>}
          </>
        )
        return change ? (
          <button
            key={key}
            className="anglePic"
            aria-label={(photo ? 'Replace ' : 'Add ') + spec.name.toLowerCase() + ' view'}
            aria-pressed={active === key}
            onClick={() => setActive(key)}
          >
            {content}
          </button>
        ) : (
          <div key={key} className="anglePic">
            {content}
          </div>
        )
      })}
    </div>
  )
}

export function HairScan({ cut, config, close, apply, manual }) {
  const sample = cut.source === demo
  const [photos, setPhotos] = useState(
    sample ? { side: angles.side.example, crown: angles.crown.example } : {},
  )
  const [active, setActive] = useState(sample ? null : 'side')
  const [camera, setCamera] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [cloud, setCloud] = useState(false)
  const [review, setReview] = useState(null)
  const [edits, setEdits] = useState({})
  const [warning, setWarning] = useState('')
  const input = useRef(null)
  const task = useRef(null)
  const alive = useRef(true)
  const panel = useRef(null)
  const ready = photos.side && photos.crown
  const busy = !!status
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
      task.current?.abort()
    }
  }, [])
  useEffect(() => {
    const dialog = panel.current?.closest('dialog')
    if (dialog && !camera) dialog.scrollTop = 0
  }, [review, camera])
  function leave(fn) {
    task.current?.abort()
    fn()
  }
  function select(key) {
    setCloud(false)
    setActive(key)
    setError('')
  }
  function upload() {
    setCamera(false)
    input.current?.click()
  }
  async function addPhoto(value) {
    if (!value || busy || !active) return
    setCamera(false)
    setError('')
    setStatus('Checking photo…')
    try {
      const src = typeof value === 'string' ? value : await prepare(value)
      const photo = await forScan(src)
      if (!alive.current) return
      const other = active === 'side' ? 'crown' : 'side'
      if (photo === photos[other] || photo === (await forScan(cut.source)))
        throw Error('Use a different angle for each photo. Please replace this view.')
      if (!alive.current) return
      setPhotos((prev) => ({ ...prev, [active]: photo }))
      setActive(photos[other] ? null : other)
      setCloud(false)
    } catch (e) {
      if (alive.current) setError(e.message || 'Couldn’t read that photo. Try another.')
    } finally {
      if (alive.current) setStatus('')
    }
  }
  async function analyse() {
    if (!ready || busy) return
    setError('')
    setWarning('')
    const controller = new AbortController()
    task.current = controller
    const { signal } = controller
    setStatus('Checking all three views…')
    try {
      const source = await forScan(cut.source)
      const side = sample ? await forScan(photos.side) : photos.side
      const crown = sample ? await forScan(photos.crown) : photos.crown
      if (signal.aborted) return
      const payload = { source, side, crown }
      const local = await request('hair-scan', payload, undefined, signal)
      if (signal.aborted) return
      let opinion
      if (cloud && config.enabled) {
        setStatus('Getting Sarvam’s second opinion…')
        try {
          opinion = await request('hair-opinion', payload, config.key, signal)
          if (!opinion?.hair || !opinion.confidence) throw Error()
        } catch {
          if (signal.aborted) return
          opinion = null
          setWarning('Sarvam couldn’t complete the scan. Showing the local estimates.')
        }
      }
      if (signal.aborted) return
      const scan = readScan(local, opinion)
      const previous = Object.fromEntries((cut.manual || []).map((k) => [k, cut.hair[k]]))
      setEdits(previous)
      setReview(scan)
      setCloud(false)
    } catch (e) {
      if (!signal.aborted) {
        setError(e.message)
        setCloud(false)
        if (!sample)
          setActive(
            /\b(top|crown)\b/i.test(e.message) ? 'crown' : /\bside\b/i.test(e.message) ? 'side' : null,
          )
      }
    } finally {
      if (!signal.aborted) setStatus('')
    }
  }
  const draft = review && reviewScan(review, edits)
  const unknown = draft && Object.values(draft.hair).includes('unknown')
  const title = active ? angles[active].title : sample ? 'Try the sample scan' : 'Three views ready'
  const hint = active
    ? angles[active].hint
    : sample
      ? 'These three example photos show how to frame each view.'
      : 'Tap a side or top photo to replace it. Use dry hair without a hat, filters or heavy styling products.'
  return (
    <>
      <Dialog title="Scan my hair" close={() => leave(close)}>
        <div className="scanPanel" ref={panel}>
          <div className="scanMonty">
            <MontyActor quiet />
            <div>
              <span className="kicker">
                {review
                  ? review.method + ' · Estimates'
                  : active
                    ? (active === 'side' ? 'Side' : 'Top') + ' view'
                    : 'Monty’s hair check'}
              </span>
              <h3>{review ? 'Check my estimates' : title}</h3>
              <p aria-live="polite">{review ? reviewTip(draft.hair) : hint}</p>
            </div>
          </div>
          <PhotoStrip
            source={cut.source}
            photos={photos}
            active={active}
            setActive={select}
            locked={busy || !!review}
            demoMode={sample}
          />
          {review ? (
            <div className="scanReview">
              {warning && <p role="status">{warning}</p>}
              {!!review.conflicts.length && (
                <p>
                  Local and Sarvam estimates differed. I used the more cautious estimate. You can correct
                  it below.
                </p>
              )}
              <HairFields
                prefix="scan"
                hair={draft.hair}
                confidence={draft.scan.confidence}
                changeHair={(k, v) => setEdits((current) => ({ ...current, [k]: v }))}
              />
              {draft.manual.length > 0 && (
                <button className="textBtn" onClick={() => setEdits({})}>
                  Reset to photo estimates
                </button>
              )}
              <p className="scanFine">
                {unknown ? '“Unsure” means the photos don’t show enough detail. ' : ''}Coverage is how
                much scalp is visible. Photos can’t measure strand density or exact length.
              </p>
              <div className="btns">
                <button
                  className="outline"
                  onClick={() => {
                    setReview(null)
                    setActive(null)
                  }}
                >
                  <ArrowLeft /> Back
                </button>
                <button className="primary fill" onClick={() => apply(draft)}>
                  Use these details <Check />
                </button>
              </div>
            </div>
          ) : (
            <>
              <input
                ref={input}
                hidden
                type="file"
                accept="image/png,image/jpeg,image/webp"
                aria-label={'Upload ' + (active === 'crown' ? 'top' : 'side') + ' photo'}
                onChange={(e) => {
                  const file = e.target.files[0]
                  e.target.value = ''
                  addPhoto(file)
                }}
              />
              {error && <Info>{error}</Info>}
              {busy ? (
                <p className="scanWorking" role="status">
                  <LoaderCircle className="spin" />
                  {status}
                </p>
              ) : (
                <>
                  {active && (
                    <div className="scanActions">
                      <button className="primary" onClick={() => setCamera(true)}>
                        <Camera />
                        Take photo
                      </button>
                      <button className="outline" onClick={upload}>
                        <Images />
                        Upload photo
                      </button>
                    </div>
                  )}
                  {ready &&
                    (!active ? (
                      <div className="scanSend">
                        {config.enabled && (
                          <label className="switchLabel row">
                            Send all three photos to Sarvam for a second opinion
                            <input
                              type="checkbox"
                              checked={cloud}
                              onChange={(e) => setCloud(e.target.checked)}
                            />
                          </label>
                        )}
                        <button className="primary wide" onClick={analyse}>
                          <ScanLine />
                          Analyse hair
                          <ArrowRight />
                        </button>
                      </div>
                    ) : (
                      <button className="textBtn" onClick={() => select(null)}>
                        Keep this photo
                      </button>
                    ))}
                </>
              )}
              <p className="scanFine">
                <LockKeyhole size={15} />
                {cloud
                  ? 'Sarvam will receive these three photos after the local check. Credits may apply.'
                  : 'Local scan. The extra photos are discarded when you leave this scan.'}
              </p>
              <button className="scanManual textBtn" onClick={() => leave(manual)}>
                Enter manually
              </button>
            </>
          )}
        </div>
      </Dialog>
      {camera && active && (
        <SelfieCamera angle={active} onPhoto={addPhoto} close={() => setCamera(false)} upload={upload} />
      )}
    </>
  )
}
