import React, { useEffect, useRef } from 'react'

// Coordinates follow the photograph, including the offset between rotor,
// protective cage and badge. Scaling each axis keeps all three registered.
const width = 160,
  height = 180,
  scale = 2
const style = {
  position: 'absolute',
  left: (1020 / 1935) * 100 + '%',
  top: (148 / 813) * 100 + '%',
  width: (width / 1935) * 100 + '%',
  height: (height / 813) * 100 + '%',
  filter: 'blur(.34px)',
  pointerEvents: 'none',
}
const { PI, cos, sin } = Math
const tau = 2 * PI

function oval(c, x, y, rx, ry) {
  c.beginPath()
  c.ellipse(x, y, rx, ry, 0.05, 0, tau)
}

function layer(paint) {
  const el = document.createElement('canvas')
  el.width = width * scale
  el.height = height * scale
  const c = el.getContext('2d')
  c.scale(scale, scale)
  oval(c, 86, 89, 62, 79.6)
  c.clip()
  paint(c)
  return el
}

function back(c) {
  // A little light from the open window passes through the back wires.
  const wall = c.createLinearGradient(20, 105, 130, 40)
  wall.addColorStop(0, '#363923')
  wall.addColorStop(0.55, '#405043')
  wall.addColorStop(1, '#566047')
  c.fillStyle = wall
  c.fillRect(0, 0, width, height)
  let seed = 1428
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < 3600; i++) {
    c.fillStyle = i % 2 ? '#110b0726' : '#c3c2791a'
    c.fillRect(width * random(), height * random(), 1.4, 1.1)
  }
  c.strokeStyle = '#14130fc2'
  c.lineWidth = 0.72
  for (let i = 3; i <= 12; i++) {
    const r = i / 12
    oval(c, 64 + 20 * r * r, 89, 62 * r, 79 * r)
    c.stroke()
  }
  c.fillStyle = '#21160e'
  c.beginPath()
  c.moveTo(35, 95)
  c.lineTo(67, 82)
  c.lineTo(74, 159)
  c.lineTo(49, 170)
  c.fill()
  const motor = c.createLinearGradient(0, 60, 0, 127)
  motor.addColorStop(0, '#64503a')
  motor.addColorStop(0.4, '#18120e')
  motor.addColorStop(0.76, '#0e0c09')
  motor.addColorStop(1, '#352917')
  c.fillStyle = motor
  c.beginPath()
  c.moveTo(74, 68)
  c.bezierCurveTo(23, 73, 19, 72, 20, 92)
  c.bezierCurveTo(19, 117, 42, 113, 74, 119)
  c.fill()
  oval(c, 74, 91, 22, 28)
  c.fill()
}

// Each blade has a swept tip and a twisted metal section. Rotate it in
// shaft space, then project through the fan's yaw and slight downward tilt.
function blade(c, a) {
  function point(r, chord, z = 0) {
    const t = r / 72
    const pitch = 0.72 - 0.37 * t
    const along = chord * cos(pitch) + 9 * t * t
    const depth = z + chord * sin(pitch)
    const x = cos(a) * r - sin(a) * along,
      y = sin(a) * r + cos(a) * along
    return [84 + 0.765 * x + 0.626 * depth, 89 + 0.96 * y - 0.027 * x + 0.034 * depth]
  }
  const light = 0.5 + 0.5 * (0.8 * cos(a) + 0.6 * sin(a))
  const g = c.createLinearGradient(...point(38, -16), ...point(38, 19))
  g.addColorStop(0, '#19130e')
  g.addColorStop(0.12, '#35251a')
  g.addColorStop(
    0.63,
    'rgb(' + (48 + 42 * light) + ',' + (36 + 32 * light) + ',' + (24 + 19 * light) + ')',
  )
  g.addColorStop(1, '#221d14')
  c.beginPath()
  c.moveTo(...point(4, -5))
  c.bezierCurveTo(...point(28, -9), ...point(45, -22), ...point(64, -19))
  c.bezierCurveTo(...point(74, -16), ...point(76, 15), ...point(62, 20))
  c.bezierCurveTo(...point(47, 25), ...point(22, 9), ...point(6, 5))
  c.closePath()
  c.fillStyle = g
  c.fill()
  c.strokeStyle = '#120f0bb5'
  c.lineWidth = 1
  c.stroke()
  c.beginPath()
  c.moveTo(...point(32, 13))
  c.quadraticCurveTo(...point(65, 30), ...point(69, 7))
  c.strokeStyle = 'rgba(223,174,100,' + (0.06 + 0.24 * light) + ')'
  c.stroke()
}

function grille(c) {
  const edge = c.createRadialGradient(97, 91, 14, 95, 92, 78)
  edge.addColorStop(0, '#160b05a1')
  edge.addColorStop(0.36, '#140d0533')
  edge.addColorStop(0.76, '#2c1b0708')
  edge.addColorStop(1, '#11090350')
  c.fillStyle = edge
  c.fillRect(0, 0, width, height)
  const metal = c.createLinearGradient(44, 45, 135, 108)
  metal.addColorStop(0, '#35271b')
  metal.addColorStop(0.23, '#ba9874')
  metal.addColorStop(0.4, '#73543a')
  metal.addColorStop(0.7, '#231b11')
  metal.addColorStop(1, '#98734b')
  function wire(w) {
    c.strokeStyle = '#120e0ae8'
    c.lineWidth = w
    c.stroke()
    c.strokeStyle = metal
    c.lineWidth = w * 0.48
    c.stroke()
  }
  for (let i = 3; i <= 13; i++) {
    const f = i / 13
    oval(c, 98 - 12 * f * f, 91 - 2 * f, 62 * f, 79.8 * f)
    wire(i === 13 ? 2.5 : 1.72)
  }
  for (let i = 0; i < 8; i++) {
    const a = (i * PI) / 4
    c.beginPath()
    c.moveTo(98, 91)
    c.quadraticCurveTo(99 + 32 * cos(a), 91 + 41 * sin(a), 86 + 64 * cos(a), 90 + 82 * sin(a))
    wire(2.53)
  }
}

// Three identical blades need just a third of a revolution. Cache the
// short exposure sequence once so no extra WebGL context is needed.
const frameCount = 15
function exposures() {
  const wall = layer(back),
    cage = layer(grille)
  return Array.from({ length: frameCount }, (_, i) =>
    layer((c) => {
      c.drawImage(wall, 0, 0, width, height)
      for (let j = -2; j <= 2; j++) {
        c.globalAlpha = [0.15, 0.33, 0.84, 0.33, 0.15][j + 2]
        for (let n = 0; n < 3; n++) blade(c, ((n + (i + j * 0.39) / frameCount) * tau) / 3)
      }
      c.globalAlpha = 1
      c.drawImage(cage, 0, 0, width, height)
      // Let the actual brass hub and black outer lip show through.
      c.globalCompositeOperation = 'destination-out'
      oval(c, 98.2, 90.8, 13.5, 17.5)
      c.fill()
    }),
  )
}

export default function WallFan() {
  const fan = useRef(null)
  useEffect(() => {
    const el = fan.current,
      c = el.getContext('2d')
    if (!c) return
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    let playing = !motion.matches && document.documentElement.dataset.motion !== 'paused'
    let visible = false,
      frames,
      frame = 0,
      timer
    function sync() {
      clearInterval(timer)
      if (!playing || !visible || document.hidden) return
      frames ??= exposures()
      function turn() {
        c.clearRect(0, 0, el.width, el.height)
        c.drawImage(frames[frame], 0, 0)
        frame = (frame + 1) % frameCount
      }
      turn()
      timer = setInterval(turn, 1000 / 30)
    }
    function change(event) {
      playing =
        typeof event.detail === 'boolean'
          ? event.detail
          : !motion.matches && document.documentElement.dataset.motion !== 'paused'
      sync()
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      sync()
    })
    observer.observe(el)
    window.addEventListener('cutsync:motion', change)
    motion.addEventListener('change', change)
    document.addEventListener('visibilitychange', sync)
    return () => {
      clearInterval(timer)
      observer.disconnect()
      window.removeEventListener('cutsync:motion', change)
      motion.removeEventListener('change', change)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [])
  return (
    <canvas ref={fan} style={style} width={width * scale} height={height * scale} aria-hidden="true" />
  )
}
