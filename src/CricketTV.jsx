import React, { useEffect, useRef, useState } from 'react'

// Both plates use the same curved CRT glass. Each has a different bezel
// position in the room, set in the stylesheet along with the wall clock.
const screen = {
  position: 'absolute',
  left: 'var(--tv-x)',
  top: 'var(--tv-y)',
  width: 'var(--tv-w)',
  height: 'var(--tv-h)',
  padding: 0,
  background: 'none',
  border: 0,
  borderRadius: '16% 38% 19% 21%',
  pointerEvents: 'auto',
}
const defaultGlass =
  'M13 1.3 C47 .1 140 13 151 22 C160 30 161 86 157 116 Q155 154 148 156.5 C138 160 65 153 14 142 Q1 140 2 122 Q1 78 4 16 Q4 2 13 1.3Z'
const ink = '#182335',
  ivory = '#fffae0',
  shadow = '#cbc39c'
const clamp = (t) => Math.min(1, Math.max(0, t))
const ease = (t) => (3 - 2 * t) * t * t

function shapes(c) {
  const rect = (color, x, y, w, h) => {
    c.fillStyle = color
    c.fillRect(x, y, w, h)
  }
  const spot = (color, x, y, w, h = w) => {
    c.beginPath()
    c.ellipse(x, y, w, h, 0, 0, Math.PI * 2)
    c.fillStyle = color
    c.fill()
  }
  const line = (color, w, ...points) => {
    c.beginPath()
    points.forEach(([x, y]) => c.lineTo(x, y))
    c.lineWidth = w
    c.strokeStyle = color
    c.stroke()
  }
  return { rect, spot, line }
}

// Pre-render the grass, crowd, boundary ropes, crease and wicket.
function stadium() {
  const layer = document.createElement('canvas')
  layer.width = layer.height = 320
  const c = layer.getContext('2d')
  c.scale(2, 2)
  const { rect, spot, line } = shapes(c)
  rect('#31424a', 0, 0, 160, 160)
  let seed = 89
  function random() {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  const colors = ['#625741', '#f4d19a', '#414237', '#d48b42', '#96895d', '#dbc993', '#24354c']
  for (let i = 0; i < 930; i++) {
    const x = random() * 160,
      y = random() * 38
    spot(colors[Math.floor(random() * colors.length)], x, y, 1.2, 2.2)
    spot(random() < 0.5 ? '#472e28' : '#a28061', x, y - 1.6, 0.8)
  }
  rect('#e4be78', 0, 29, 160, 1.4)
  rect('#365f62', 0, 30, 160, 10)
  for (let i = 0; i < 6; i++) rect(i % 2 ? '#a95932' : '#246460', 30 * i, 30, 26, 10)
  rect('#f5d679', 0, 39, 160, 3)
  for (let i = 0; i < 8; i++) rect(i % 2 ? '#809738' : '#91a441', 0, 42 + i * 16, 160, 16)
  line('#cf9d59', 21, [-4, 114], [167, 102])
  line('#e4b66a', 15, [-4, 113], [167, 101])
  for (let i = 0; i < 350; i++) {
    const x = random() * 160,
      y = 113 - x * 0.07 + (random() - 0.5) * 19
    line('#98603a64', 0.6, [x, y], [x + random() * 3, y])
  }
  line(ivory, 1.4, [102, 93], [99, 120])
  for (let x = 113; x <= 121; x += 4) {
    rect('#675530', x - 1, 88, 2.6, 23)
    rect('#ffdf89', x - 1, 88, 1.5, 23)
  }
  rect('#ffeca4', 112, 87, 10, 1.5)
  for (let i = 0; i < 12600; i++)
    rect(i % 2 ? '#ffe69846' : '#36180038', random() * 160, random() * 160, 0.7, 0.9)
  return layer
}

// Time, hips x/y, head x/y, glove x/y, bat angle and front foot x.
// Preserve momentum at contact instead of easing into the ball.
const poses = [
  [0, 97, 86, 90, 57, 85, 74, 4, 85],
  [1.4, 101, 87, 92, 56, 93, 71, -61, 86],
  [2, 98, 88, 89, 55, 94, 67, -87, 80],
  [2.5, 92, 89, 85, 57, 79, 70, 18, 74],
  [2.7, 90, 90, 83, 58, 72, 69, 100, 74],
  [2.87, 90, 89, 84, 56, 71, 60, 166, 74],
  [3.25, 92, 86, 89, 51, 82, 45, 267, 74],
  [3.65, 92, 86, 90, 51, 85, 47, 306, 74],
  [4.8, 93, 86, 90, 52, 84, 52, 312, 74],
  [6.5, 96, 86, 91, 54, 88, 69, 340, 82],
  [8, 97, 86, 90, 57, 85, 74, 364, 85],
]

function cricket(c, t) {
  const { line, spot } = shapes(c)
  const i = poses.findIndex((p) => p[0] > t)
  const a = poses[i - 1],
    b = poses[i]
  const f = (t - a[0]) / (b[0] - a[0])
  const [, x, y, hx, hy, gx, gy, angle, foot] = a.map(
    (v, j) => v + (b[j] - v) * (i >= 4 && i <= 7 ? f : ease(f)),
  )

  function kit(color, w, ...p) {
    line('#393226a6', w + 1.4, ...p)
    if (color === ivory || color === shadow) {
      const [[x1, y1], [x2, y2]] = p
      const length = Math.max(1, Math.hypot(x1 - x2, y1 - y2))
      const dx = (Math.abs(y1 - y2) * w * 0.5) / length,
        dy = (Math.abs(x1 - x2) * w * 0.5) / length
      const g = c.createLinearGradient(x1 - dx, y1 - dy, x1 + dx, y1 + dy)
      g.addColorStop(0, '#c5ae82')
      g.addColorStop(0.2, color)
      g.addColorStop(0.62, color === ivory ? '#ffecca' : '#b1a481')
      g.addColorStop(1, '#766854')
      line(g, w, ...p)
    } else line(color, w, ...p)
  }
  function boot(x, y, dir) {
    kit(ivory, 4, [x, y - 2], [x + dir * 5, y - 1])
    line(ink, 1.4, [x - 2 * dir, y + 1], [x + 7 * dir, y + 1])
  }
  function cap(x, y, dir) {
    spot('#723d28', x, y + 5, 4.1, 6)
    spot(ink, x, y, 6, 6.6)
    spot('#aa5931', x + dir * 1.7, y + 2, 4.5, 4.8)
    spot('#eea561', x + dir * 4, y + 2, 2.3, 2.5)
    line('#5d3526', 1.5, [x + dir * 2, y + 1], [x + dir * 6, y + 1.5])
    spot('#172c4a', x, y - 2, 6.3, 5.4)
    line(ink, 2, [x - dir * 5, y], [x + dir * 9, y + 0.2])
    line('#556682', 1, [x - dir * 4, y - 4], [x, y - 6])
    spot('#ffcd51', x + dir * 3, y - 3, 1)
  }
  // Batter. Separate leading and trailing legs keep both feet planted on strike.
  spot('#37421ca3', 101, 113, 36, 2.5)
  line('#78582d72', 4, [foot, 113], [foot + 22, 114], [foot + 36, 112])
  kit(shadow, 8, [x, y], [102, 98], [109, 110])
  boot(109, 111, -1)
  kit(ivory, 9, [x, y], [foot - 2, 98], [foot, 112])
  kit('#ffeac3', 6, [foot - 2, 98], [foot, 109])
  boot(foot, 113, -1)
  kit(ivory, 16, [x, y - 3], [hx + 2, hy + 12])
  line('#93784a', 1.5, [x - 7, y - 3], [x + 6, y - 4])
  line('#d4bf97', 1, [x - 6, y - 7], [x + 2, y - 10])
  cap(hx, hy, -1)
  const elbow = [gx + 8, gy + 8]
  kit('#a86237', 4.7, elbow, [gx, gy])
  kit(ivory, 6.6, [hx + 5, hy + 12], elbow)
  kit('#a86237', 4.7, [hx - 3, hy + 15], [gx, gy])
  kit(ivory, 6, [hx - 4, hy + 12], [hx - 4, hy + 16])
  c.save()
  c.translate(gx, gy)
  c.rotate((angle * Math.PI) / 180)
  kit('#983b28', 3, [-3, 0], [14, 0])
  kit('#ffcd72', 6, [14, 0], [30, 0])
  line('#fff2ad', 1.5, [13, -1.5], [31, -1.5])
  line('#713e2b', 7, [-1, 0], [5, 0])
  line(ivory, 5, [-1, 0], [5, 0])
  line('#b45a31', 1.7, [1, -2], [1, 2])
  c.restore()

  // The delivery bounces on the strip, then flies up over the boundary.
  const bounce = clamp((t - 1.85) / 0.6)
  const rise = clamp((t - 2.45) / 0.25)
  const flight = clamp((t - 2.7) / 0.88)
  const bx = -6 + 52 * bounce + 21 * rise - 85 * flight
  const by = 69 + 38 * bounce * bounce - 13 * rise - 127 * flight + 41 * flight * flight
  if (flight > 0) line('#ffe79bba', 2, [bx + 10, by + 13 - 8 * flight], [bx, by])
  spot(ink, bx, by, 3.7)
  spot('#d72d19', bx, by, 2.9)
  spot('#fff9df', bx - 0.9, by - 0.9, 1.2)

  // Close-in fielder in the foreground turns to follow the shot.
  const turn = ease(clamp((t - 2.8) / 0.65)) - ease(clamp((t - 5.7) / 1.3))
  const crouch = Math.sin((t * Math.PI) / 4) * 2
  const px = 33 - 5 * turn,
    py = 108 + crouch - 7 * turn
  const shoulder = px + 7 - 13 * turn
  spot('#36412488', 34, 134, 23, 3)
  kit(shadow, 9, [px, py], [20, 117], [17, 131])
  boot(17, 132, 1)
  kit(ivory, 10, [px, py], [45, 118], [48, 134])
  boot(48, 134, 1)
  kit(ivory, 17, [px, py - 1], [shoulder, py - 18])
  line('#cdb68d', 1.5, [px - 4, py - 9], [px + 6, py - 5])
  line('#cdb68d', 1, [px - 4, py - 7], [px + 3, py - 10])
  line('#74573d', 2, [px - 8, py - 2], [px + 8, py])
  const hand = shoulder + 11 - 21 * turn
  kit('#a86137', 4, [shoulder + 6, py - 8], [hand, py + 5])
  kit(ivory, 7, [shoulder + 5, py - 16], [shoulder + 6, py - 8])
  cap(shoulder + 3 - 7 * turn, py - 29, turn > 0.52 ? -1 : 1)

  if (t > 3.7 && t < 5.8) {
    c.save()
    c.translate(80, 76)
    const s = ease(clamp((t - 3.7) / 0.34)) * ease(clamp((5.8 - t) / 0.28))
    c.scale(s, s)
    c.rotate(-0.14)
    spot('#203046', 0, 0, 81, 34)
    spot('#bf4025', 0, 0, 79, 31)
    c.textAlign = 'center'
    c.font = 'italic 1000 56px Arial, sans-serif'
    c.fillStyle = ink
    c.fillText('SIX!', 1, 22)
    c.fillStyle = '#ffed9e'
    c.fillText('SIX!', 0, 18)
    c.restore()
  }
}

function testCard(c, t) {
  const { rect, spot } = shapes(c)
  const bars = ['#eee7cd', '#e7bf47', '#4fbbb2', '#68894b', '#b65985', '#d44e38', '#294367']
  bars.forEach((color, i) => rect(color, 24 * i, 0, 24, 160))
  spot(ink, 80, 74, 55)
  spot('#eee7cd', 80, 74, 52)
  rect(ink, 29, 58, 102, 34)
  c.fillStyle = '#ffe391'
  c.font = 'bold 26px monospace'
  c.textAlign = 'center'
  c.fillText('CH 02', 80, 84)
  rect('#af3825', 77, 31, 6, 22)
  rect('#af3825', 77, 97, 6, 22)
  rect('#ffffff66', 0, (t * 80) % 160, 160, 3)
}

export function CricketTV({ style, glassPath = defaultGlass }) {
  const ref = useRef(null)
  const [tuned, setTuned] = useState(true)
  useEffect(() => {
    const el = ref.current
    const c = el.getContext('2d')
    if (!c) return
    const field = stadium()
    const glass = new Path2D(glassPath)
    const shade = c.createRadialGradient(79, 78, 38, 79, 78, 101)
    shade.addColorStop(0, '#fff7bb00')
    shade.addColorStop(0.74, '#33231528')
    shade.addColorStop(1, '#071326b5')
    let elapsed = 0,
      timer,
      visible = true,
      last = 0
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    let playing = document.documentElement.dataset.motion !== 'paused' && !reduced.matches
    function draw() {
      c.setTransform(2, 0, 0, 2, 0, 0)
      c.clearRect(0, 0, 160, 160)
      c.save()
      c.clip(glass)
      c.fillStyle = ink
      c.fillRect(0, 0, 160, 160)
      c.transform(1.08, 0.085, -0.028, 1.05, -4, -5)
      c.lineJoin = c.lineCap = 'round'
      if (tuned) {
        c.drawImage(field, 0, 0, 160, 160)
        cricket(c, (elapsed + 1.15) % 8)
      } else testCard(c, elapsed)
      const { rect, spot } = shapes(c)
      for (let y = 0; y < 160; y += 3.2) rect('#0e183631', 0, y, 160, 0.9)
      for (let i = 0; i < 480; i++)
        rect(i % 2 ? '#f2eabc52' : '#1744653d', Math.random() * 160, Math.random() * 160, 1.1, 0.7)
      rect('#86bed725', 0, 0, 160, 160)
      spot('#eff9f113', 46, 32, 64, 27)
      rect(shade, 0, 0, 160, 160)
      c.restore()
    }
    function sync() {
      clearInterval(timer)
      draw()
      if (!playing || !visible || document.hidden) return
      last = performance.now()
      timer = setInterval(() => {
        const now = performance.now()
        elapsed += Math.min(100, now - last) / 1000
        last = now
        draw()
      }, 50)
    }
    function motion(e) {
      playing =
        typeof e.detail === 'boolean'
          ? e.detail
          : !reduced.matches && document.documentElement.dataset.motion !== 'paused'
      sync()
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      sync()
    })
    observer.observe(el)
    window.addEventListener('cutsync:motion', motion)
    reduced.addEventListener('change', motion)
    document.addEventListener('visibilitychange', sync)
    sync()
    return () => {
      observer.disconnect()
      clearInterval(timer)
      window.removeEventListener('cutsync:motion', motion)
      reduced.removeEventListener('change', motion)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [tuned, glassPath])
  return (
    <button
      type="button"
      style={{ ...screen, ...style }}
      aria-label="Switch TV channel"
      title={tuned ? 'Cricket · Switch channel' : 'Test card · Back to cricket'}
      onClick={() => setTuned((value) => !value)}
    >
      <canvas
        ref={ref}
        width={320}
        height={320}
        style={{ display: 'block', width: '100%', height: '100%', filter: 'saturate(.73) blur(.38px)' }}
        aria-hidden="true"
      />
    </button>
  )
}
