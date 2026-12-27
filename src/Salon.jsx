import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Bell, BellOff, Pause, Play, Volume2, VolumeX } from 'lucide-react'
import { CricketTV } from './CricketTV'
import { watchStudioAudio } from './radioFocus'
import { asset } from './runtime'
import { guidance } from './hair'
import { lookFor } from './shop/look'
import { Stage, use, useProp } from './shop/stage'
import { play, setSound, soundOn } from './shop/sound'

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

export function SoundSwitch() {
  const [on, set] = useState(soundOn)
  const label = on ? 'Mute shop sounds' : 'Play shop sounds'
  return (
    <button
      type="button"
      className="motionSwitch soundSwitch"
      title={label}
      aria-label={label}
      onClick={() => {
        setSound(!on)
        set(!on)
        play('tap')
      }}
    >
      {on ? <Bell /> : <BellOff />}
    </button>
  )
}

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
  useProp('radio', () => setEnabled((v) => !v))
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

// What can be used by pointing at it in the room.
const props = {
  camera: 'Take a photo',
  album: 'Saved cuts',
  radio: 'Radio',
}
const chatter = [
  'Mind the step. The chair is older than both of us.',
  'India needs forty from thirty balls. Easy.',
  'My father cut hair at this same mirror.',
  'Good hair is half patience, half chai.',
]

// Fetch the shop at once, next to the first page instead of after it.
const shopReady = import('./shop/Shop3D')
shopReady.catch(() => {})

/** The shutter rolls up when the shop is ready. The controls never wait for it. */
function Shutter({ open, part }) {
  const [gone, setGone] = useState(false)
  useEffect(() => {
    if (!open) return
    const id = setTimeout(() => setGone(true), 1100)
    return () => clearTimeout(id)
  }, [open])
  if (gone) return null
  return (
    <div className={'shutter' + (open ? ' up' : '')} aria-hidden="true">
      <div className="shutterSign">
        <img src={asset('pole.svg')} alt="" />
        <strong>Monty’s is opening</strong>
        <i>
          <b style={{ transform: `scaleX(${Math.max(0.06, part)})` }} />
        </i>
      </div>
    </div>
  )
}

/** The shop, with the current step of the visit playing inside it. */
export function Salon({ children, page, notify, cut, busy, pendingStyle, saved, onAlbum }) {
  const root = useRef(null)
  const canvas = useRef(null)
  const shop = useRef(null)
  const scroller = useRef(null)
  const [renderer, setRenderer] = useState('loading')
  const [part, setPart] = useState(0)
  const [reports, setReports] = useState({})
  const [pointed, setPointed] = useState(null)
  const [line, setLine] = useState(-1)
  const report = useCallback((id, patch) => {
    setReports((all) => {
      const next = { ...all }
      if (patch) next[id] = patch
      else delete next[id]
      return next
    })
  }, [])
  const told = useMemo(() => Object.assign({}, ...Object.values(reports)), [reports])
  const live = renderer === 'live'

  const cutting = !!(busy && pendingStyle)
  const look = useMemo(() => {
    if (cutting)
      return lookFor({
        cut: {
          ...cut,
          appliedHair: cut.hair,
          style: pendingStyle,
          preview: {},
          advice: guidance(cut.hair, pendingStyle),
        },
        page: 'preview',
      })
    return lookFor({ cut: told.draft ? { ...cut, plan: told.draft } : cut, page, hover: told.hover })
  }, [cut, page, cutting, pendingStyle, told.draft, told.hover])
  const markers = page === 'photo' && !told.reviewing && !busy ? Object.keys(props) : []
  const scene = {
    page,
    look,
    busy: cutting,
    seated: !!cut.source,
    reviewing: !!told.reviewing,
    list: told.list || [],
    hover: told.hover?.id,
    selected: cut.preview && cut.style?.id,
    field: told.field,
    step: page === 'barber' ? cut.step || 0 : 0,
    visit: page === 'barber' && !!cut.visit,
    talking: line >= 0,
    markers: [...markers, ...(busy ? [] : ['monty'])],
  }
  const latest = useRef(scene)
  latest.current = scene
  const act = useRef(null)
  act.current = (prop) => {
    play('pick')
    if (prop === 'monty') setLine((i) => (i + 1) % chatter.length)
    else if (prop === 'album') onAlbum()
    else use(prop)
  }
  useEffect(() => {
    if (line < 0) return
    const id = setTimeout(() => setLine(-1), 4200)
    return () => clearTimeout(id)
  }, [line])
  useEffect(() => setLine(-1), [page, busy])

  useEffect(() => {
    let disposed = false
    shopReady
      .then(({ mountShop }) =>
        disposed
          ? null
          : mountShop(canvas.current, {
              onReady: () => setRenderer('live'),
              onLost: () => setRenderer('fallback'),
              onPick: (prop) => act.current(prop),
              onHover: setPointed,
              onProgress: setPart,
            }),
      )
      .then((made) => {
        if (!made) return
        if (disposed) return made.dispose()
        shop.current = made
        made.set(latest.current)
        return made.start()
      })
      .catch((err) => {
        console.warn('3D salon unavailable', err)
        if (!disposed) setRenderer('fallback')
      })
    return () => {
      disposed = true
      shop.current?.dispose()
      shop.current = null
    }
  }, [])
  // Panels are measured after they have been laid out.
  useLayoutEffect(() => {
    shop.current?.set(latest.current)
  }, [JSON.stringify(scene), renderer, children])

  useEffect(() => {
    if (!cutting) return
    const id = setInterval(() => play('snip'), 420)
    return () => clearInterval(id)
  }, [cutting])
  const before = useRef(page)
  useLayoutEffect(() => {
    scroller.current.scrollTop = 0
    if (before.current !== page) play(page === 'preview' ? 'bell' : 'tap')
    before.current = page
  }, [page])
  const seated = useRef(!!cut.source)
  useEffect(() => {
    if (cut.source && !seated.current) play('chair')
    seated.current = !!cut.source
  }, [cut.source])

  return (
    <Stage.Provider value={report}>
      <div
        className="salonRoom"
        data-step={page}
        data-renderer={renderer}
        data-busy={cutting}
        ref={root}
      >
        <section className="shopScene" aria-label="Inside Monty’s Hair Saloon">
          <div className="shopPhoto" data-renderer={renderer}>
            <img
              className="shopImage"
              alt="Monty’s Hair Saloon, 1994"
              src={asset('salon/panorama.webp')}
            />
            {renderer === 'fallback' && <RenderedLoop />}
            <canvas
              className="shopCast"
              ref={canvas}
              role="img"
              aria-hidden={!live}
              aria-label={
                cut.source
                  ? 'Monty with a customer in the barber chair'
                  : 'Monty waiting next to an empty barber chair'
              }
            />
          </div>
          <Shutter open={renderer !== 'loading'} part={part} />
          <div className="tvSet" data-anchor="tv" hidden={page !== 'photo' || !!told.reviewing}>
            <CricketTV />
          </div>
        </section>
        <div className="stageArea" aria-hidden="true" />
        {live && (
          <div className="propTags" aria-hidden="true">
            {markers.map((id) => (
              <span key={id} data-anchor={'prop:' + id} className={pointed === id ? 'on' : ''}>
                {props[id]}
                {id === 'album' && saved > 0 && <b>{saved}</b>}
              </span>
            ))}
            {line >= 0 && (
              <p className="speech" data-anchor="talk">
                {chatter[line]}
              </p>
            )}
          </div>
        )}
        <div className="screenScroll" ref={scroller}>
          <div className="studioScreen">{children}</div>
        </div>
        <Radio notify={notify} />
      </div>
    </Stage.Provider>
  )
}
