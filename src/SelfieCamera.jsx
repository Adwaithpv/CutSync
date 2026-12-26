import React, { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  Camera,
  CameraOff,
  FlipHorizontal,
  LoaderCircle,
  RotateCcw,
  Sun,
  Timer,
  Upload,
  X,
} from 'lucide-react'
import { Dialog } from './components'
import { resize } from './data'
import './selfie.css'

function cameraProblem(name) {
  switch (name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'Allow camera access in your browser settings and try again, or upload a photo.'
    case 'NotFoundError':
      return 'We couldn’t find a camera. Connect one or upload a photo.'
    case 'NotReadableError':
      return 'Another app may be using your camera. Close it and try again, or upload a photo.'
    default:
      return 'The camera couldn’t start. Try again or upload a photo.'
  }
}

// Match the square viewfinder even if the camera supplies a landscape stream.
// Only the live view is mirrored so the saved hair part stays on its actual side.
function takeFrame(video) {
  const { videoWidth: w, videoHeight: h } = video
  const size = Math.min(w, h)
  if (!size || video.readyState < 2) throw Error()
  if (w === h) return resize(video, 1280)
  const canvas = document.createElement('canvas')
  const edge = Math.min(size, 1280)
  canvas.width = canvas.height = edge
  canvas.getContext('2d').drawImage(video, (w - size) / 2, (h - size) / 2, size, size, 0, 0, edge, edge)
  return canvas.toDataURL('image/png')
}

const sideGuide = {
  title: 'Side view',
  hint: 'Turn 45–90° to show one ear. Keep your temple, hair and neckline inside the guide.',
  outline:
    'M52 116C52 58 96 23 161 23C227 23 255 67 255 112C255 125 247 135 251 142L270 171Q276 183 257 185L251 187Q260 196 250 202Q257 209 247 215L248 229Q246 248 218 246L191 244Q178 248 181 280L78 280Q96 251 88 211C69 189 51 165 52 116Z',
}
const crownGuide = {
  title: 'Top view',
  hint: 'Tip your head down until the camera sees the crown. Centre the top of your head in the oval.',
  outline:
    'M160 27C224 27 267 73 267 149C267 234 222 288 160 288C98 288 53 234 53 149C53 73 96 27 160 27Z',
}

// Keep guidance in the UI layer. Only the camera pixels enter the analysis.
function Viewfinder({ guide, flipped }) {
  const outline = guide?.outline || 'M160 24a99 129 0 1 0 0 258a99 129 0 1 0 0-258Z'
  return (
    <svg className="selfieTarget" viewBox="0 0 320 320" fill="none" aria-hidden="true">
      <g transform={flipped ? 'translate(320 0) scale(-1 1)' : undefined}>
        <path fill="rgba(9,22,41,.45)" fillRule="evenodd" d={'M0 0H320V320H0Z ' + outline} />
        <path d={outline} stroke="white" strokeDasharray="5 5" />
        {guide === sideGuide && (
          <g className="angleMarks">
            <path d="M164 185C147 170 145 145 162 143C180 140 185 165 177 183Q171 196 164 185Z" />
            <path d="M122 157H142M135 150L142 157L135 164" />
          </g>
        )}
        {guide === crownGuide && (
          <g className="angleMarks">
            <circle cx="160" cy="148" r="39" strokeDasharray="3 8" />
            <path d="M160 132V140 M160 156V164 M144 148H152 M168 148H176" />
          </g>
        )}
      </g>
      <path
        d="M16 44V23Q16 16 23 16H44 M276 16H297Q304 16 304 23V44 M304 276V297Q304 304 297 304H276 M44 304H23Q16 304 16 297V276"
        stroke="var(--gold)"
        strokeWidth="4"
        strokeLinecap="round"
      />
    </svg>
  )
}

export function SelfieCamera({ onPhoto, close, upload, angle }) {
  const video = useRef(null)
  const timer = useRef(null)
  const guide = angle === 'side' ? sideGuide : angle === 'crown' ? crownGuide : null
  const [timed, setTimed] = useState(true)
  const [flipped, setFlipped] = useState(false)
  const [count, setCount] = useState(0)
  const [attempt, setAttempt] = useState(0)
  const [ready, setReady] = useState(false)
  const [issue, setIssue] = useState('')

  function cancelTimer() {
    clearInterval(timer.current)
    timer.current = null
    setCount(0)
  }

  useEffect(() => {
    const view = video.current
    setReady(false)
    setCount(0)
    let disposed = false
    let stream
    function release() {
      disposed = true
      stream?.getTracks().forEach((t) => t.stop())
      if (view.srcObject === stream) view.srcObject = null
    }
    function fail(message) {
      if (disposed) return
      cancelTimer()
      release()
      setIssue(message)
    }
    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        return fail('Camera access is unavailable in this browser. You can still upload a photo.')
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: 'user' },
            width: { ideal: 1280 },
            height: { ideal: 1280 },
            aspectRatio: { ideal: 1 },
          },
        })
        // Permission can resolve after the user has already closed the dialog.
        if (disposed) return release()
        stream.getVideoTracks()[0].onended = () =>
          fail('Camera disconnected. Try again or upload a photo.')
        view.srcObject = stream
        await view.play()
        if (!disposed) setReady(true)
      } catch (e) {
        fail(cameraProblem(e.name))
      }
    }
    function pause() {
      if (document.hidden) cancelTimer()
    }
    document.addEventListener('visibilitychange', pause)
    start()
    return () => {
      clearInterval(timer.current)
      timer.current = null
      document.removeEventListener('visibilitychange', pause)
      release()
    }
  }, [attempt, guide])

  function capture() {
    let photo
    try {
      photo = takeFrame(video.current)
      if (!photo.startsWith('data:image/png')) throw Error()
    } catch {
      video.current.srcObject?.getTracks().forEach((t) => t.stop())
      setIssue('We couldn’t capture that frame. Try again or upload a photo.')
      return
    }
    onPhoto(photo)
  }

  function trigger() {
    if (timer.current !== null) return cancelTimer()
    if (!guide || !timed) return capture()
    let seconds = 3
    setCount(seconds)
    timer.current = setInterval(() => {
      seconds -= 1
      if (seconds > 0) return setCount(seconds)
      cancelTimer()
      if (!document.hidden && video.current) capture()
    }, 1000)
  }

  function retry() {
    setIssue('')
    setReady(false)
    setAttempt((n) => n + 1)
  }

  return (
    <Dialog title={guide?.title || 'Take a photo'} close={close}>
      <div className={guide ? 'selfieCamera angleCamera' : 'selfieCamera'}>
        {issue ? (
          <div className="selfieIssue" role="alert">
            <CameraOff aria-hidden="true" />
            <p>{issue}</p>
          </div>
        ) : (
          <>
            <div className="selfieFrame">
              <video ref={video} autoPlay muted playsInline aria-label="Mirrored camera preview" />
              {ready ? (
                <Viewfinder guide={guide} flipped={guide === sideGuide && flipped} />
              ) : (
                <div role="status" className="selfieLoading">
                  <LoaderCircle className="spin" aria-hidden="true" />
                  Allow camera access to start
                </div>
              )}
              {ready && guide === sideGuide && !count && (
                <button
                  type="button"
                  className="flipGuide"
                  aria-pressed={flipped}
                  onClick={() => setFlipped((x) => !x)}
                >
                  <FlipHorizontal aria-hidden="true" /> Flip guide
                </button>
              )}
              {guide && (
                <div role="status" className="selfieCount" aria-atomic="true">
                  {count || ''}
                </div>
              )}
            </div>
            <p className="selfieHint">
              <Sun aria-hidden="true" />
              {guide?.hint ||
                'Face the light and look straight ahead. Keep your hair and both ears inside the oval.'}
            </p>
            {guide && (
              <div className="angleOptions">
                <button
                  type="button"
                  disabled={!!count}
                  aria-label="3-second timer"
                  aria-pressed={timed}
                  onClick={() => setTimed((x) => !x)}
                >
                  <Timer aria-hidden="true" /> {timed ? 'Timer · 3s' : 'Timer off'}
                </button>
                <button type="button" className="textBtn" disabled={!!count} onClick={upload}>
                  <Upload aria-hidden="true" /> Upload photo
                </button>
              </div>
            )}
          </>
        )}
        <div className="selfieControls">
          {issue ? (
            <>
              <button className="outline" onClick={retry}>
                <RotateCcw aria-hidden="true" /> Try again
              </button>
              <button className="primary" onClick={upload}>
                <Upload aria-hidden="true" /> Upload photo
              </button>
            </>
          ) : (
            <>
              <button className="outline" onClick={close}>
                <ArrowLeft aria-hidden="true" /> Back
              </button>
              <button className="primary" disabled={!ready} onClick={trigger}>
                {count ? (
                  <>
                    <X aria-hidden="true" /> Cancel timer
                  </>
                ) : (
                  <>
                    <Camera aria-hidden="true" /> Capture
                  </>
                )}
              </button>
            </>
          )}
        </div>
      </div>
    </Dialog>
  )
}
