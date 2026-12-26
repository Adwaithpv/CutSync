import React, { useState, useRef, useEffect, useLayoutEffect } from 'react'
import {
  Pause,
  Play,
  Volume2,
  VolumeX,
  Scissors,
  ZoomIn,
  ZoomOut,
  Minus,
  Maximize2,
  Minimize2,
  PanelRightOpen,
} from 'lucide-react'
import { CricketTV } from './CricketTV'
import WallFan from './WallFan'
import { watchStudioAudio } from './radioFocus'
import { asset } from './runtime'

export function MotionSwitch() {
  const [on, setOn] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    function change() {
      setOn(!query.matches)
    }
    query.addEventListener('change', change)
    return () => query.removeEventListener('change', change)
  }, [])
  useLayoutEffect(() => {
    document.documentElement.dataset.motion = on ? 'playing' : 'paused'
    window.dispatchEvent(new CustomEvent('cutsync:motion', { detail: on }))
  }, [on])
  const label = on ? 'Pause salon motion' : 'Play salon motion'
  return (
    <button
      type="button"
      className="motionSwitch"
      onClick={() => setOn(!on)}
      title={label}
      aria-label={label}
    >
      {on ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
    </button>
  )
}

export function ShopOrnament() {
  return (
    <div className="shopOrnament" aria-hidden="true">
      <i />✦<Scissors />✦<i />
    </div>
  )
}

const dust = Array.from({ length: 44 }, (_, i) => ({
  left: ((i * 37.3) % 92) + 2 + '%',
  top: ((i * 17.2) % 76) + 17 + '%',
  animationDelay: -((i * 1.79) % 11) + 's',
  animationDuration: 6 + ((i * 3.14) % 7) + 's',
  '--drift': ((i * 23) % 60) - 25 + 'px',
  width: ((i * 13) % 5) * 0.45 + 1 + 'px',
}))

function RenderedLoop() {
  const video = useRef(null)
  useEffect(() => {
    const player = video.current
    function sync() {
      if (document.documentElement.dataset.motion === 'paused' || document.hidden) player.pause()
      else player.play().catch(() => {})
    }
    document.addEventListener('visibilitychange', sync)
    window.addEventListener('cutsync:motion', sync)
    sync()
    return () => {
      window.removeEventListener('cutsync:motion', sync)
      document.removeEventListener('visibilitychange', sync)
      player.pause()
    }
  }, [])
  return (
    <video
      muted
      playsInline
      loop
      className="shopPoster"
      ref={video}
      poster={asset('salon/cast.webp')}
      src={asset('salon/cast.webm')}
      aria-label="Recorded animation of Monty cutting hair"
    />
  )
}
function ShopScene() {
  const canvas = useRef(null)
  const [state, setState] = useState('loading')
  const [close, setClose] = useState(false)
  useEffect(() => {
    let disposed = false,
      release
    import('./Studio3D')
      .then(async ({ mountStudio }) => {
        if (disposed) return
        release = await mountStudio(
          canvas.current,
          () => setState('live'),
          () => setState('fallback'),
        )
        if (disposed) release()
      })
      .catch((err) => {
        console.warn('3D salon unavailable', err)
        setState('fallback')
      })
    return () => {
      disposed = true
      release?.()
    }
  }, [])
  return (
    <section className="shopScene" aria-label="Inside Monty’s Hair Saloon" data-close={close}>
      <div className="shopPhoto" data-renderer={state}>
        <div className="shopInterior">
          <picture>
            <source
              media="(max-width:760px), (max-aspect-ratio:1/1)"
              srcSet={asset('salon/room.webp')}
            />
            <img
              className="shopImage"
              fetchPriority="high"
              alt="Monty’s Hair Saloon, 1994"
              src={asset('salon/panorama.webp')}
            />
          </picture>
          <div className="shopFocus" aria-hidden="true" />
          <CricketTV />
          <WallFan />
          <div className="shopTube" aria-hidden="true" />
          <div className="clockSweep" aria-hidden="true" />
          <div className="glint" aria-hidden="true" />
        </div>
        {state === 'loading' && <img className="shopPoster" src={asset('salon/cast.webp')} alt="" />}
        {state === 'fallback' && <RenderedLoop />}
        <canvas
          className="shopCast"
          ref={canvas}
          role="img"
          aria-hidden={state !== 'live'}
          aria-label="Monty cutting a customer’s hair in the barber chair"
        />
        <div className="studioDust" aria-hidden="true">
          {dust.map((style, i) => (
            <i key={i} style={style} />
          ))}
        </div>
        <div className="shopSun" aria-hidden="true" />
        <div className="counterScene" aria-hidden="true">
          <img src={asset('salon/bench.webp')} alt="" />
          <div className="chaiCloud">
            <b />
            <b />
            <b />
          </div>
        </div>
      </div>
      {state === 'live' && (
        <button
          type="button"
          className="lensButton"
          onClick={() => setClose(!close)}
          aria-label={close ? 'Wide salon view' : 'Close-up salon view'}
          title={close ? 'Return to wide view' : 'Move closer to the chair'}
        >
          {close ? <ZoomOut /> : <ZoomIn />}
        </button>
      )}
    </section>
  )
}

function Radio({ notify }) {
  const audio = useRef(null)
  const [enabled, setEnabled] = useState(false)
  const [volume, setVolume] = useState(32)
  const [quiet, setQuiet] = useState(false)
  const [hidden, setHidden] = useState(document.hidden)
  const playing = enabled && !hidden && !quiet
  useEffect(() => watchStudioAudio(setQuiet), [])
  useEffect(() => {
    function visibility() {
      setHidden(document.hidden)
    }
    document.addEventListener('visibilitychange', visibility)
    return () => document.removeEventListener('visibilitychange', visibility)
  }, [])
  useLayoutEffect(() => {
    audio.current.volume = volume / 100
  }, [volume])
  const alert = useRef(notify)
  alert.current = notify
  useEffect(() => {
    const player = audio.current
    if (!playing) {
      player.pause()
      return
    }
    let current = true
    player.play().catch(() => {
      if (!current) return
      setEnabled(false)
      alert.current('Unable to play the radio. Check sound permissions and try again.')
    })
    return () => {
      current = false
      player.pause()
    }
  }, [playing])
  const label = enabled ? 'Turn off salon radio' : 'Turn on salon radio'
  function toggle() {
    setEnabled(!enabled)
  }
  return (
    <div className={'radioDeck' + (playing ? ' tuned' : '')} role="group" aria-label="Salon radio">
      <audio ref={audio} loop preload="none" src={asset('salon/radio.mp3')} />
      <div className="radioGrille" aria-hidden="true" />
      <button
        className="tunerPower"
        type="button"
        onClick={toggle}
        aria-label={label}
        title={label + ' · Afternoon at Monty’s'}
        aria-pressed={enabled}
      >
        <span className="radioKnob">{enabled ? <Volume2 /> : <VolumeX />}</span>
        <span className="stationLabel">
          <span>Salon Radio</span>
          <small>
            <i />
            {enabled ? (quiet ? 'On hold' : 'On air') : 'Off'}
          </small>
        </span>
      </button>
      <div className="tunerWindow" style={{ '--tune': (volume - 1) / 99 }}>
        <div aria-hidden="true" className="tunerScale">
          {[88, 92, 96, 100, 104, 108].map((v) => (
            <span key={v}>{v}</span>
          ))}
        </div>
        <span aria-hidden="true" className="tunerNotch" />
        <input
          type="range"
          min="1"
          max="100"
          aria-label="Salon radio volume"
          title="Radio volume"
          value={volume}
          onChange={(e) => {
            setVolume(+e.target.value)
            setEnabled(true)
          }}
        />
      </div>
      <div className="radioGrille" aria-hidden="true" />
    </div>
  )
}

/** Keep a dragged fitting window inside the usable area even after a
 * resize or a change from the short photo step to a long barber plan. */
function useWindowPosition(frame, expanded) {
  const hold = useRef(null)
  const place = (x, y) => {
    const panel = frame.current
    const space = panel.parentElement
    const clamp = (value, free) => Math.max(0, Math.min(free, value)) + 'px'
    panel.style.setProperty('--wx', clamp(x, space.clientWidth - panel.offsetWidth))
    panel.style.setProperty('--wy', clamp(y, space.clientHeight - panel.offsetHeight))
  }
  function reset() {
    frame.current.style.removeProperty('--wx')
    frame.current.style.removeProperty('--wy')
    hold.current = null
  }
  useLayoutEffect(() => {
    const panel = frame.current
    const observer = new ResizeObserver(() => {
      if (!panel.offsetWidth || !panel.style.getPropertyValue('--wx')) return
      if (expanded || matchMedia('(max-width:760px), (max-aspect-ratio:1/1)').matches) reset()
      else place(panel.offsetLeft, panel.offsetTop)
    })
    observer.observe(panel)
    observer.observe(panel.parentElement)
    return () => observer.disconnect()
  }, [expanded])
  return {
    onPointerDown(e) {
      if (expanded || !e.isPrimary || e.button !== 0) return
      e.currentTarget.setPointerCapture(e.pointerId)
      hold.current = [e.clientX - frame.current.offsetLeft, e.clientY - frame.current.offsetTop]
    },
    onPointerMove(e) {
      if (hold.current && e.currentTarget.hasPointerCapture(e.pointerId))
        place(e.clientX - hold.current[0], e.clientY - hold.current[1])
    },
    onLostPointerCapture: () => {
      hold.current = null
    },
    onDoubleClick: reset,
    onKeyDown(e) {
      if (e.key === 'Home') return reset()
      const delta = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[
        e.key
      ]
      if (!delta) return
      e.preventDefault()
      const step = e.shiftKey ? 48 : 12
      place(frame.current.offsetLeft + delta[0] * step, frame.current.offsetTop + delta[1] * step)
    },
    onClick(e) {
      if (!e.detail) reset()
    },
  }
}

export function Salon({ children, page, notify }) {
  const view = useRef(null)
  const frame = useRef(null)
  const smallButton = useRef(null)
  const restore = useRef(null)
  const [minimized, setMinimized] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const grip = useWindowPosition(frame, expanded)
  const swipe = useRef(null)
  useEffect(() => {
    if (!expanded || minimized) return
    function escape(e) {
      if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('dialog[open]'))
        setExpanded(false)
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [expanded, minimized])
  useLayoutEffect(() => {
    view.current.scrollTop = 0
    setMinimized(false)
  }, [page])
  function toggleSmall(next) {
    setMinimized(next)
    requestAnimationFrame(() => (next ? restore : smallButton).current?.focus({ preventScroll: true }))
  }
  const expandLabel = expanded ? 'Return to floating window' : 'Enlarge haircut window'
  return (
    <div className="salonRoom" data-step={page} data-expanded={expanded} data-minimized={minimized}>
      <ShopScene />
      <div
        className="windowSpace"
        onClick={(e) => {
          if (e.target === e.currentTarget) setExpanded(false)
        }}
      >
        <div
          className="consoleFrame"
          ref={frame}
          role="region"
          aria-label="Haircut window"
          hidden={minimized}
        >
          <div className="windowChrome">
            <button
              ref={smallButton}
              onClick={() => toggleSmall(true)}
              type="button"
              aria-label="Minimize haircut window"
              title="Minimize haircut window"
            >
              <Minus />
            </button>
            {!expanded && (
              <button
                type="button"
                className="moveWindow"
                aria-label="Move haircut window"
                title="Drag or use arrow keys to move. Double-click or press Home to reset."
                {...grip}
              >
                <span />
              </button>
            )}
            <button
              className="sheetHandle"
              type="button"
              aria-label="Resize haircut sheet"
              onPointerDown={(e) => {
                if (!e.isPrimary) return
                swipe.current = e.clientY
                e.currentTarget.setPointerCapture(e.pointerId)
              }}
              onPointerUp={(e) => {
                if (swipe.current === null) return
                const dy = e.clientY - swipe.current
                swipe.current = null
                if (dy > 38 && !expanded) toggleSmall(true)
                else setExpanded(Math.abs(dy) < 38 ? !expanded : dy < 0)
              }}
              onPointerCancel={() => {
                swipe.current = null
              }}
              onClick={(e) => {
                if (!e.detail) setExpanded((v) => !v)
              }}
            >
              <span />
            </button>
            <button
              onClick={() => setExpanded((value) => !value)}
              type="button"
              aria-label={expandLabel}
              title={expandLabel}
            >
              {expanded ? <Minimize2 /> : <Maximize2 />}
            </button>
          </div>
          <div className="screenScroll" ref={view}>
            <div className="studioScreen">{children}</div>
          </div>
        </div>
        {minimized && (
          <button
            ref={restore}
            type="button"
            className="restoreWindow"
            aria-label="Restore haircut window"
            onClick={() => toggleSmall(false)}
          >
            <PanelRightOpen />
            Open{' '}
            {
              {
                photo: 'photo',
                style: 'styles',
                preview: 'preview',
                barber: 'barber plan',
                saved: 'saved cuts',
              }[page]
            }
          </button>
        )}
      </div>
      <Radio notify={notify} />
    </div>
  )
}
