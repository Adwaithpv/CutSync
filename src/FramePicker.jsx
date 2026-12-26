import React, { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Check, Pause, Play, StepBack, StepForward, VolumeX } from 'lucide-react'
import { resize } from './data'
import './frame.css'

const STEP = 1 / 30
const unsupported = 'This video could not be read. Try an H.264 MP4 or add a screenshot instead.'

function clock(seconds) {
  const ticks = Math.round(seconds * 100)
  return Math.floor(ticks / 6000) + ':' + ((ticks % 6000) / 100).toFixed(2).padStart(5, '0')
}

export function FramePicker({ file, onFrame, onCancel }) {
  const video = useRef(null)
  const [at, setAt] = useState(0)
  const [duration, setDuration] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [ready, setReady] = useState(false)
  const [seeking, setSeeking] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const el = video.current
    setError('')
    setDuration(0)
    setAt(0)
    setPlaying(false)
    setReady(false)
    setSeeking(false)
    if (!(file instanceof Blob) || !file.size) {
      setError(unsupported)
      return
    }
    const url = URL.createObjectURL(file)
    let probing = false
    const timer = setTimeout(() => setError(unsupported), 15000)
    function fail() {
      clearTimeout(timer)
      setReady(false)
      setError(unsupported)
    }
    function sync() {
      if (el.duration === Infinity && !probing && el.readyState >= 1) {
        // Browser recordings sometimes have no duration until their last packet is read.
        probing = true
        el.currentTime = 1e9
        return
      }
      if (!Number.isFinite(el.duration) || el.duration <= 0) return
      setDuration(el.duration)
      if (probing) {
        probing = false
        el.currentTime = 0
      }
      if (el.readyState < 2 || !el.videoWidth || !el.videoHeight) return
      clearTimeout(timer)
      setReady(true)
      setAt(Math.min(el.duration, el.currentTime))
    }
    const events = ['loadedmetadata', 'loadeddata', 'durationchange', 'seeked', 'canplay']
    events.forEach((name) => el.addEventListener(name, sync))
    el.addEventListener('error', fail)
    el.muted = true
    el.src = url
    return () => {
      clearTimeout(timer)
      events.forEach((name) => el.removeEventListener(name, sync))
      el.removeEventListener('error', fail)
      el.pause()
      el.removeAttribute('src')
      el.load()
      URL.revokeObjectURL(url)
    }
  }, [file])

  function seek(position) {
    const el = video.current
    el.pause()
    el.currentTime = Math.min(Math.max(0, duration - 0.001), Math.max(0, position))
    setAt(el.currentTime)
    setSeeking(el.seeking)
  }

  async function toggle() {
    const el = video.current
    if (!el.paused) return el.pause()
    if (el.ended || el.currentTime >= duration - 0.001) el.currentTime = 0
    try {
      await el.play()
    } catch (err) {
      if (err.name !== 'AbortError') setError(unsupported)
    }
  }

  function capture() {
    const el = video.current
    el.pause()
    if (!ready || el.seeking || el.readyState < 2) return
    let image
    try {
      image = resize(el, 1280)
      if (!image.startsWith('data:image/png;')) throw Error()
    } catch {
      setError('Unable to capture this frame. Try a screenshot instead.')
      return
    }
    onFrame(image, el.currentTime)
  }

  return (
    <div className="framePicker">
      <p className="muted intro">Choose a sharp frame with one face and the full haircut visible.</p>
      <div className="frameStage">
        <video
          ref={video}
          playsInline
          muted
          preload="auto"
          disablePictureInPicture
          disableRemotePlayback
          aria-label="Muted video preview"
          onTimeUpdate={(e) => {
            const el = e.currentTarget
            if (ready && !el.seeking) setAt(Math.min(el.currentTime, duration))
          }}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onSeeking={() => setSeeking(true)}
          onSeeked={(e) => setSeeking(e.currentTarget.seeking)}
        />
        {ready && !error && (
          <button
            type="button"
            className="frameOverlay"
            aria-label={playing ? 'Pause preview' : 'Play preview'}
            onClick={toggle}
          >
            <VolumeX />
          </button>
        )}
        {!ready && !error && <span role="status">Opening video…</span>}
      </div>
      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : (
        <>
          <input
            type="range"
            className="frameRange"
            min={0}
            max={duration || 1}
            step="0.001"
            aria-label="Video position"
            aria-valuetext={clock(at)}
            value={at}
            disabled={!ready}
            onChange={(e) => seek(Number(e.target.value))}
            onKeyDown={(e) => {
              if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
                e.preventDefault()
                seek(at + (e.key === 'ArrowRight' ? STEP : -STEP))
              }
            }}
          />
          <div className="frameTools">
            <div>
              <button
                type="button"
                disabled={!ready || at <= 0}
                onClick={() => seek(at - STEP)}
                aria-label="Step back"
                title="Back 1/30 second"
              >
                <StepBack />
              </button>
              <button
                type="button"
                disabled={!ready}
                className="framePlay"
                onClick={toggle}
                aria-label={playing ? 'Pause video' : 'Play video'}
              >
                {playing ? <Pause /> : <Play />}
              </button>
              <button
                type="button"
                disabled={!ready || at >= duration - 0.001}
                onClick={() => seek(at + STEP)}
                aria-label="Step forward"
                title="Forward 1/30 second"
              >
                <StepForward />
              </button>
            </div>
            <span>
              <b>{clock(at)}</b> / {clock(duration)}
            </span>
          </div>
        </>
      )}
      <div className="btns">
        <button type="button" className="outline" onClick={onCancel}>
          <ArrowLeft />
          Back
        </button>
        {!error && (
          <button type="button" className="primary fill" disabled={!ready || seeking} onClick={capture}>
            Use this frame <Check />
          </button>
        )}
      </div>
      <p className="smallNote">Your video stays on this device. Only the selected frame is used.</p>
    </div>
  )
}

export default FramePicker
