import React, { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  Crop,
  ExternalLink,
  Film,
  ImagePlus,
  Instagram,
  Link2,
  LoaderCircle,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react'
import { Dialog, Info, CameraView } from './components'
import FramePicker from './FramePicker'
import { loadImage, prepare, request, resize } from './data'
import { parseSocial, referenceName, sharedText, timeLabel } from './social'
import './references.css'
import { hosted } from './runtime'

const mediaTypes = 'image/png,image/jpeg,image/webp,video/mp4,video/quicktime,video/webm,video/x-m4v'
const hint = 'Use photos and videos you have permission to share. Videos stay on this device.'
function Mark({ platform }) {
  if (platform === 'Instagram') return <Instagram className="igMark" />
  if (platform === 'Pinterest')
    return (
      <span className="pinMark" aria-hidden="true">
        P
      </span>
    )
  return <ImagePlus />
}

function parse(raw) {
  try {
    return parseSocial(sharedText(raw))
  } catch {
    return null
  }
}

export function ReferenceStrip({ refs = [], inspect, add }) {
  if (!refs.length) return null
  return (
    <section className="refStrip" aria-label="References for the barber">
      <div className="row">
        <b>References · {refs.length}</b>
        {refs.length < 6 && (
          <button className="textBtn addRef" onClick={add}>
            <Plus />
            Add
          </button>
        )}
      </div>
      <div className="refList">
        {refs.map((item, i) => (
          <button
            key={item.id}
            onClick={() => inspect(item)}
            title={referenceName(item)}
            aria-label={'View ' + referenceName(item) + ' ' + (i + 1)}
          >
            {item.image ? <img src={item.image} alt="" /> : <Mark platform={item.platform} />}
            {item.image && item.url && (
              <i>
                <Mark platform={item.platform} />
              </i>
            )}
            {item.url && <span className="printSource">{item.url}</span>}
          </button>
        ))}
      </div>
    </section>
  )
}

function Source({ link }) {
  return (
    <a className="refSource" href={link.url} target="_blank" rel="noopener noreferrer">
      <Mark platform={link.platform} />
      <span>Open {referenceName(link)}</span>
      <ExternalLink />
    </a>
  )
}
function ImageCrop({ photo, box, setBox }) {
  const [crop, setCrop] = useState(false)
  const start = useRef(null)
  function point(e) {
    const r = e.currentTarget.getBoundingClientRect(),
      unit = (x) => Math.max(0, Math.min(1, x))
    return { x: unit((e.clientX - r.left) / r.width), y: unit((e.clientY - r.top) / r.height) }
  }
  function move(e) {
    if (!start.current) return
    const a = start.current,
      b = point(e)
    setBox({
      x: Math.min(a.x, b.x),
      y: Math.min(a.y, b.y),
      w: Math.abs(a.x - b.x),
      h: Math.abs(a.y - b.y),
    })
  }
  return (
    <>
      <div className="referenceViewport">
        <div
          className={'cropArea ' + (crop ? 'drawing' : '')}
          onPointerDown={(e) => {
            if (!crop || e.button !== 0) return
            e.currentTarget.setPointerCapture(e.pointerId)
            start.current = point(e)
            setBox(null)
          }}
          onPointerMove={move}
          onPointerUp={(e) => {
            if (!start.current) return
            move(e)
            start.current = null
          }}
          onPointerCancel={() => {
            start.current = null
            setBox(null)
          }}
        >
          <img src={photo} draggable="false" alt="Selected haircut reference" />
          {box && (
            <span
              className="cropBounds"
              style={{
                left: box.x * 100 + '%',
                top: box.y * 100 + '%',
                width: box.w * 100 + '%',
                height: box.h * 100 + '%',
              }}
            />
          )}
        </div>
      </div>
      <div className="cropTools">
        <button
          className={'outline small ' + (crop ? 'cropActive' : '')}
          onClick={() => {
            setCrop(!crop)
            setBox(null)
          }}
        >
          {crop ? (
            <>
              <RotateCcw />
              Reset crop
            </>
          ) : (
            <>
              <Crop />
              Crop
            </>
          )}
        </button>
        <small>
          {crop
            ? 'Drag a box around one head, including all the hair.'
            : 'Keep the whole head and both eyes in view.'}
        </small>
      </div>
    </>
  )
}
async function cropImage(src, box) {
  if (!box) return src
  const im = await loadImage(src),
    w = Math.round(im.width * box.w),
    h = Math.round(im.height * box.h)
  if (Math.min(w, h) < 120)
    throw Error('That crop is too small. Include more of the head or use a larger photo.')
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  c.getContext('2d').drawImage(
    im,
    Math.round(im.width * box.x),
    Math.round(im.height * box.y),
    w,
    h,
    0,
    0,
    w,
    h,
  )
  return c.toDataURL('image/png')
}
export default function ReferenceSheet({
  existing,
  close,
  attach,
  remove,
  tryOn,
  fitting,
  fitError,
  clearError,
  initialLink = '',
  initialFile,
}) {
  const [raw, setRaw] = useState(initialLink || existing?.url || ''),
    [linked, setLink] = useState(
      existing?.url ? { url: existing.url, platform: existing.platform } : null,
    )
  const [file, setFile] = useState(null),
    [photo, setPhoto] = useState(existing?.image || ''),
    [time, setTime] = useState(existing?.seconds)
  const [err, setErr] = useState(''),
    [checking, setChecking] = useState(false),
    [busy, setBusy] = useState(false),
    [box, setBox] = useState(null),
    [camera, setCamera] = useState(false)
  const [note, setNote] = useState(''),
    [editing, setEditing] = useState(false)
  const fileInput = useRef(null),
    seq = useRef(0)
  const link = linked || parse(raw),
    locked = fitting || busy
  const viewing = existing && !editing
  function clear() {
    setErr('')
    clearError()
  }
  function setPicture(src, seconds) {
    clear()
    setTime(seconds)
    setBox(null)
    setCamera(false)
    setPhoto(src)
  }
  function restart() {
    seq.current++
    setChecking(false)
    clear()
    setPhoto('')
    setBox(null)
    setTime(undefined)
    setFile(null)
    setCamera(false)
    setEditing(true)
  }
  function editRaw(s) {
    seq.current++
    clear()
    setChecking(false)
    setNote('')
    setLink(null)
    setRaw(s)
  }
  function requireLink() {
    if (raw.trim() && !link) {
      setErr('Paste a link to a Pin, Reel or post, or clear the link to use a file alone.')
      return false
    }
    return true
  }
  async function lookup() {
    clear()
    if (!requireLink() || !link) return
    const ticket = ++seq.current
    setChecking(true)
    setNote('')
    try {
      const result = await request('social', { url: link.url })
      if (seq.current !== ticket) return
      const full = parse(result.url) || link
      setLink(full)
      setRaw(full.url)
      if (result.image) {
        const im = await loadImage(result.image)
        if (ticket !== seq.current) return
        if (Math.min(im.width, im.height) < 120) throw Error()
        setPicture(resize(im, 1280))
      } else
        setNote(
          result.message || 'No public preview. Attach a screenshot or video, or keep just the link.',
        )
    } catch {
      if (seq.current === ticket)
        setNote('No preview available. You can still save the link or attach a screenshot or video.')
    } finally {
      if (seq.current === ticket) setChecking(false)
    }
  }
  async function pick(f) {
    if (!f || locked || !requireLink()) return
    clear()
    seq.current++
    setChecking(false)
    if (f.type.startsWith('video/') || /\.(mp4|mov|m4v|webm)$/i.test(f.name)) {
      if (f.size > 300 * 1024 * 1024) return setErr('Choose a clip under 300 MB.')
      setFile(f)
      setTime(undefined)
      return
    }
    setBusy(true)
    try {
      setPicture(await prepare(f))
    } catch (e) {
      setErr(e.message)
    } finally {
      setBusy(false)
    }
  }
  useEffect(() => {
    if (initialFile) pick(initialFile)
    return () => {
      seq.current++
    }
  }, [])
  useEffect(() => {
    if (file || photo || camera || viewing) return
    function paste(e) {
      const f = e.clipboardData?.files?.[0]
      if (f) {
        e.preventDefault()
        pick(f)
        return
      }
      const t = e.clipboardData?.getData('text/plain')
      if (t && parse(t)) {
        e.preventDefault()
        editRaw(sharedText(t))
      }
    }
    window.addEventListener('paste', paste)
    return () => window.removeEventListener('paste', paste)
  })
  async function useRefPhoto(tryNow) {
    if (!requireLink() || locked) return
    clear()
    setBusy(true)
    try {
      const image = photo ? await cropImage(photo, box) : undefined
      const item = { id: existing?.id || crypto.randomUUID(), image, seconds: time, ...(link || {}) }
      if (!item.image && !item.url) throw Error('Choose a photo or paste a link.')
      if (tryNow) await tryOn(item)
      else attach(item)
    } catch (e) {
      setErr(e.message)
    } finally {
      setBusy(false)
    }
  }
  const title = photo
    ? Number.isFinite(time)
      ? 'Frame at ' + timeLabel(time)
      : link
        ? referenceName(link)
        : 'Your reference'
    : file
      ? 'Choose a frame'
      : camera
        ? 'Take a photo'
        : viewing
          ? 'Saved reference'
          : existing
            ? 'Edit reference'
            : 'Add a reference'
  return (
    <Dialog title={title} close={locked ? () => {} : close}>
      <div className="refSheet">
        {camera ? (
          <CameraView onExit={() => setCamera(false)} onPhoto={(src) => setPicture(src)} />
        ) : file && !photo ? (
          <FramePicker file={file} onFrame={setPicture} onCancel={restart} />
        ) : photo || viewing ? (
          <>
            {photo && <ImageCrop photo={photo} box={box} setBox={setBox} />}
            {link && <Source link={link} />}
            {!photo && (
              <p className="muted">
                This link is attached to your plan. Add a screenshot or a frame from a saved video to try
                the cut.
              </p>
            )}
            {(err || fitError) && <Info>{err || fitError}</Info>}
            {fitError && (
              <p className="muted">
                Try a tighter crop, or attach this view to show the barber without changing your preview.
              </p>
            )}
            <div className="refActions">
              {photo && tryOn && (
                <button className="primary wide" disabled={locked} onClick={() => useRefPhoto(true)}>
                  {locked ? (
                    <>
                      <LoaderCircle className="spin" />
                      Fitting…
                    </>
                  ) : (
                    <>
                      Try on this cut
                      <ArrowRight />
                    </>
                  )}
                </button>
              )}
              {photo && (!viewing || box) && (
                <button className="outline wide" disabled={locked} onClick={() => useRefPhoto(false)}>
                  <Check />
                  {existing ? 'Update reference' : 'Add to plan only'}
                </button>
              )}
              <div className="row">
                <button
                  className="textBtn"
                  disabled={locked}
                  onClick={() => {
                    if (file && photo) {
                      setPhoto('')
                      setBox(null)
                      clear()
                    } else restart()
                  }}
                >
                  <ArrowLeft />
                  {file ? 'Choose another frame' : viewing ? 'Edit reference' : 'Change source'}
                </button>
                {existing && (
                  <button className="textBtn" disabled={locked} onClick={() => remove(existing)}>
                    <Trash2 />
                    Remove
                  </button>
                )}
              </div>
            </div>
          </>
        ) : (
          <>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                if (!hosted) lookup()
              }}
            >
              <div className="sourceTitle">
                <Mark platform="Pinterest" />
                <Instagram className="igMark" />
                <label htmlFor="socialUrl">Pinterest or Instagram</label>
              </div>
              <div className="pasteLine">
                <Link2 />
                <input
                  id="socialUrl"
                  type="text"
                  inputMode="url"
                  autoComplete="off"
                  spellCheck="false"
                  placeholder="Paste a Pin, Reel or post link"
                  value={raw}
                  onChange={(e) => editRaw(e.target.value)}
                />
                {raw && (
                  <button
                    type="button"
                    aria-label="Clear link"
                    onClick={() => {
                      editRaw('')
                      fileInput.current?.focus()
                    }}
                  >
                    <X />
                  </button>
                )}
              </div>
              {raw.trim() && (
                <div className="linkOptions">
                  {link && <Source link={link} />}
                  {note && (
                    <p role="status" className="lookupNote">
                      {note}
                    </p>
                  )}
                  <div className="btns">
                    {!hosted && (
                      <button
                        className="primary fill"
                        type="button"
                        disabled={checking || busy}
                        onClick={lookup}
                      >
                        {checking ? (
                          <>
                            <LoaderCircle className="spin" />
                            Checking…
                          </>
                        ) : note ? (
                          'Retry preview'
                        ) : (
                          'Load preview'
                        )}
                      </button>
                    )}
                    <button
                      type="button"
                      className="outline fill"
                      disabled={busy}
                      onClick={() => {
                        seq.current++
                        useRefPhoto(false)
                      }}
                    >
                      Add link only
                    </button>
                  </div>
                </div>
              )}
            </form>
            {err && <Info>{err}</Info>}
            <p className="socialHelp">
              {link
                ? hosted
                  ? 'Keep the link for your barber. For a try-on, attach a screenshot or pick a frame from a saved video.'
                  : 'A link can supply a public cover image. To pick another moment, add a saved video or screenshot below.'
                : 'Use Share → Copy link on the Pin or Reel. You can also paste a screenshot here.'}
            </p>
            <div className="orRule">
              <span>{link ? 'Attach a file' : 'Or use a file'}</span>
            </div>
            <input
              hidden
              ref={fileInput}
              type="file"
              accept={mediaTypes}
              onChange={(e) => {
                pick(e.target.files[0])
                e.target.value = ''
              }}
            />
            <button
              className="drop"
              disabled={busy}
              onClick={() => fileInput.current.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault()
                const f = e.dataTransfer.files[0]
                if (f) pick(f)
                else editRaw(sharedText(e.dataTransfer.getData('text/plain')))
              }}
            >
              <span className="mediaMarks">
                <ImagePlus />
                <Film />
              </span>
              <strong>Choose a photo or video</strong>
              <span>JPG, PNG, WebP · MP4, MOV, WebM</span>
            </button>
            <button
              className="textBtn takeRef"
              disabled={busy}
              onClick={() => {
                if (requireLink()) {
                  seq.current++
                  setChecking(false)
                  setCamera(true)
                }
              }}
            >
              <Camera />
              Use camera
            </button>
            <p className="smallNote">{hint}</p>
          </>
        )}
      </div>
    </Dialog>
  )
}
