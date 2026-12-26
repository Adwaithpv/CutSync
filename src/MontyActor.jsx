import React, { useLayoutEffect, useId, useRef } from 'react'

// Draw the barber in local coordinates. Each moving part has its own pivot.
// The head, iris, eyelid and mouth groups can move without distorting the ink.
const ink = '#142036',
  skin = '#ffb16c',
  shade = '#e87b42',
  blush = '#ed7746'
const enamel = '#fffae1',
  gold = '#ffca54',
  red = '#ef462b',
  cool = '#344865'

function Eye({ x, y, side }) {
  return (
    <g transform={'translate(' + x + ' ' + y + ') rotate(-5)'}>
      <path d="M-20 -3Q-7 -22 16 -12Q1 -14 -20 -3" fill={shade} />
      <g data-motion={'eye' + side}>
        <path
          d="M-17 2Q-2 -17 16 -3Q17 4 8 7Q-5 10 -17 2"
          fill={enamel}
          stroke={ink}
          strokeWidth="2.2"
        />
        <g data-motion="iris">
          <ellipse cx="5" cy="0" rx="8.2" ry="8.7" fill={ink} />
          <circle cx="7.4" cy="-3.6" r="2.4" fill="#fff" />
          <circle cx="1" cy="2.8" r="1.2" fill="#d6bfd2" />
        </g>
        <path d="M-21 5Q-17 -10 1 -11Q13 -11 18 -2Q7 -11 -4 -6Q-12 -4 -17 3Z" fill={ink} />
      </g>
      <path data-motion={'wink' + side} opacity="0" d="M-18 3Q0 -12 17 2Q2 -4 -18 6Z" fill={ink} />
      <path d="M-12 12Q-2 16 5 11" fill="none" stroke="#aa4829" strokeWidth="1.3" />
    </g>
  )
}

function Head({ id }) {
  const hairline =
    'M55 134Q29 126 33 99C10 76 25 54 43 52C40 33 63 28 76 31C93 4 120 22 145 9C165 -1 190 0 200 18C210 34 201 56 181 65L168 77Q145 56 103 73L76 110L70 138Z'
  const face =
    'M59 100Q68 55 129 46Q174 41 182 81C187 92 181 98 190 114Q204 131 191 145Q186 153 190 163Q189 185 172 192Q143 204 119 199Q96 193 77 170L57 145Q40 141 41 119Z'
  return (
    <g data-motion="head">
      <path d={hairline} fill={ink} stroke={ink} strokeWidth="3.6" />
      <path d={face} fill={skin} stroke={ink} strokeWidth="4" />
      <path
        d="M68 112Q84 92 102 88Q131 62 163 69L169 77Q179 84 176 93Q180 81 181 82Q177 56 167 52L89 58Z"
        fill="#e87738"
      />
      <path
        d="M75 134Q79 151 97 161Q102 177 127 184Q158 198 184 177Q177 197 145 198Q123 202 103 190Q83 176 74 164L55 142Z"
        fill={shade}
      />
      <path
        d="M84 159Q105 176 137 180Q166 192 188 166Q187 186 167 191Q139 204 118 194Z"
        fill={'url(#' + id + 'stubble)'}
      />
      <path
        d="M85 157Q115 189 135 190M110 189Q127 198 145 196"
        stroke="#ab4a2a"
        strokeWidth="1.7"
        fill="none"
      />
      <path d="M144 179Q160 177 167 173Q160 183 146 183Z" fill="#ffd391" />
      <path d="M138 175Q153 171 166 173Q158 164 138 175Z" fill={ink} opacity=".74" />
      <path
        d="M79 133Q69 138 68 118Q64 99 81 72Q114 36 181 58Q154 55 128 72Q108 85 95 83Q85 90 84 109L80 133Z"
        fill={ink}
      />
      <path d="M35 84Q46 82 67 112Q53 110 52 116Z" fill={ink} />
      <path
        d="M71 124Q57 103 46 111Q33 119 45 139Q55 154 71 147"
        fill={skin}
        stroke={ink}
        strokeWidth="3.8"
      />
      <path d="M48 129C41 115 59 111 64 126Q51 121 55 133Q52 138 62 141Q48 141 48 129" fill="#da5831" />
      <path
        d="M47 126C45 117 56 113 63 125Q55 121 54 129M60 139Q67 139 66 133"
        stroke={ink}
        strokeWidth="2.3"
        fill="none"
      />
      <path d="M80 105Q92 88 96 78Q126 68 145 57Q172 69 184 65Q161 49 143 48Q111 44 80 75Z" fill={ink} />
      <path
        d="M33 94Q13 63 45 53Q46 29 78 33C93 7 117 24 147 8C180 -9 211 12 199 43C194 63 170 77 139 63C124 58 106 94 77 82L69 106Z"
        fill={ink}
      />
      {/* Pompadour highlights. */}
      <path
        d="M77 46C101 16 131 36 153 16C167 4 191 12 193 26Q187 2 151 12C122 27 95 10 77 46"
        fill="#59718c"
      />
      <path
        d="M102 47C123 28 144 45 165 24Q177 13 190 24C178 11 164 16 152 25Q144 32 126 33Q114 33 102 47M35 83Q24 58 56 54Q43 59 41 67Z"
        fill={cool}
      />
      <path
        d="M90 62C110 45 142 54 162 35Q174 23 182 27Q171 27 162 41Q148 53 125 53Q111 52 90 62M49 64Q56 37 78 42L68 50Q52 51 49 64M40 84Q68 95 67 116L55 106Z"
        fill={cool}
      />
      <path
        d="M98 31Q110 23 127 24Q142 23 151 15Q151 20 143 22L146 23Q129 30 111 29Q104 29 98 31M172 8Q196 9 197 32Q193 15 172 8M51 51Q53 39 71 37Q59 40 51 51"
        fill={enamel}
      />
      <g stroke={cool} strokeWidth="2" fill="none">
        <path d="M78 53Q89 28 123 33M55 73Q60 52 73 54M84 60Q94 39 113 41M80 69Q92 62 110 63M50 82Q65 83 70 94M83 85Q79 97 74 110M177 58Q198 45 192 28M173 46Q182 32 187 35" />
      </g>
      <path d="M141 61C167 69 192 46 183 34C196 51 172 71 141 61" fill="#728ba7" />
      <path
        d="M133 54Q166 76 180 49Q177 67 164 67Q180 72 187 55Q190 72 175 78Q166 80 151 70Q141 65 122 70"
        fill={ink}
      />
      <path d="M154 71Q165 73 172 72L164 77ZM78 78Q70 94 74 116Q71 94 75 80Z" fill="#4c6582" />
      {/* Brows, eyes and laugh lines */}
      <g data-motion="brows" fill={ink}>
        <path d="M87 95Q97 74 121 81Q134 84 128 90Q124 95 116 90Q99 85 87 95" />
        <path d="M150 85Q151 80 160 76Q175 70 181 83Q172 77 159 86Q152 90 150 85" />
      </g>
      <Eye x={111} y={104} side="L" />
      <g transform="translate(167 99) scale(.83 .94)">
        <Eye x={0} y={0} side="R" />
      </g>
      <path d="M84 108L92 111M85 115L93 114" stroke="#9d4f2d" strokeWidth="1.6" />
      <ellipse cx="100" cy="126" rx="15" ry="9" fill={blush} opacity=".68" />
      <ellipse cx="182" cy="117" rx="7" ry="6" fill={blush} opacity=".75" />
      <path d="M126 127L151 98Q136 100 133 113Z" fill="#ffd193" />
      <path
        d="M143 98Q142 109 157 113Q172 121 158 129Q152 133 140 131L127 125Q126 117 134 120"
        fill={shade}
      />
      <path
        d="M145 97Q143 107 157 113Q168 119 161 125Q150 135 135 127M126 125Q125 119 133 120"
        stroke={ink}
        strokeWidth="2.8"
        fill="none"
      />
      <path d="M141 116Q152 110 156 118Q147 116 141 120Z" fill="#ffda98" />
      {/* The mouth opens from the top lip, with independent teeth and tongue. */}
      <g transform="translate(149 141) rotate(-7)">
        <g className="montyMouth" data-motion="mouth">
          <path
            d="M-29 -1C-18 3 11 4 29 -1C25 12 20 26 2 27C-14 27 -24 16 -29 -1Z"
            fill="#391e25"
            stroke={ink}
            strokeWidth="3"
          />
          <path d="M-23 2Q1 6 25 2L21 9Q0 15 -20 9Z" fill={enamel} />
          <path d="M-11 20Q-7 13 2 17Q12 13 17 19Q5 31 -11 20Z" fill="#ed6150" />
          <path d="M-6 19Q3 16 10 19" stroke="#ff9d89" strokeWidth="1.6" fill="none" />
        </g>
      </g>
      <g data-motion="moustache">
        <path
          d="M145 130C120 118 109 149 94 135Q86 129 94 123C85 120 77 137 93 146Q108 157 135 144Q143 140 146 135Q157 147 183 143C204 140 204 119 192 120Q199 130 187 131C170 131 162 119 145 130Z"
          fill={ink}
          stroke={ink}
          strokeWidth="1.6"
        />
        <path
          d="M93 140Q109 151 131 132C118 149 102 151 93 140M157 130Q169 129 180 136Q171 136 157 130"
          fill={cool}
        />
        <path
          d="M110 142Q118 141 125 135M185 138Q195 136 196 131"
          fill="none"
          stroke="#a6b7c4"
          strokeWidth="1.5"
        />
      </g>
    </g>
  )
}

function Shirt({ id }) {
  return (
    <g stroke={ink} strokeWidth="3.7">
      <path d="M12 325L20 243Q21 221 56 209L99 189L141 193Q198 201 216 229L228 324Z" fill={enamel} />
      <path
        d="M12 325L20 243Q21 221 56 209L99 189L141 193Q198 201 216 229L228 324Z"
        fill={'url(#' + id + 'stripe)'}
      />
      <path d="M86 159Q95 184 83 198L128 223L149 206L149 171" fill={shade} />
      <path d="M90 174Q118 203 149 197L149 207Q110 212 93 187Z" fill={ink} />
      <path d="M84 185Q91 198 136 214L107 239L69 201ZM135 214L150 194L174 206L157 236Z" fill={enamel} />
      <path d="M55 266Q86 250 179 253L193 310H49Z" fill={ink} />
      <path
        d="M57 209L72 200Q91 225 91 276L75 277Q74 232 57 209ZM169 206L182 210Q186 225 179 268L165 268Q171 218 169 206Z"
        fill={cool}
      />
      <g fill={gold} strokeWidth="3">
        <rect x="68" y="237" width="23" height="16" rx="3" transform="rotate(-8 80 245)" />
        <rect x="166" y="233" width="20" height="16" rx="3" transform="rotate(8 175 240)" />
        <path d="M71 246L90 244M168 240L184 242" />
        <circle cx="84" cy="267" r="5" />
        <circle cx="171" cy="264" r="5" />
      </g>
      <g data-motion="tie" strokeWidth="3.4">
        <path
          d="M134 220Q93 188 96 215L97 238Q97 251 135 231Q171 246 172 229L171 212Q171 192 134 220Z"
          fill={red}
        />
        <path
          d="M106 220L124 226L107 228L127 230M144 222L163 215L152 224L163 226L143 227"
          fill="#922733"
          stroke="none"
        />
        <rect x="124" y="214" width="21" height="21" rx="6" fill={red} transform="rotate(-8 132 222)" />
        <path d="M129 221L137 219M103 211L111 213M157 211L165 208" stroke="#ffae68" strokeWidth="2.4" />
      </g>
      <path d="M95 286L162 281L163 316L95 319Z" fill={cool} />
      <path d="M100 291L157 287" stroke={enamel} strokeDasharray="3 4" strokeWidth="1.2" />
    </g>
  )
}

function Comb() {
  return (
    <g data-motion="comb" stroke={ink} strokeLinejoin="round" strokeLinecap="round">
      <g transform="rotate(-14 34 255)">
        <rect x="20" y="148" width="10" height="120" fill={red} strokeWidth="3" rx="4" />
        {Array.from({ length: 14 }, (_, i) => (
          <path key={i} d={'M27 ' + (153 + i * 5) + 'h19'} strokeWidth="3" />
        ))}
      </g>
      <path
        d="M8 298L12 259Q-2 231 18 227L41 224Q58 218 56 234L60 253L48 263L55 302"
        strokeWidth="4"
        fill={skin}
      />
      <path d="M17 263Q30 276 49 253L49 277L30 291Z" fill={shade} stroke="none" />
      <path
        d="M17 232Q16 220 36 218L51 219Q60 220 57 230Q64 236 58 243Q62 255 46 256Q35 254 31 250"
        fill={skin}
        strokeWidth="3.4"
      />
      <path
        d="M55 230L42 230M58 243L43 242M25 257Q37 243 30 239L39 236Q50 225 30 226L19 227Q5 228 9 247"
        fill={skin}
        strokeWidth="3"
      />
      <path d="M12 282L53 275L57 286L9 293Z" fill={red} strokeWidth="3" />
      <circle cx="40" cy="282" r="6" fill={gold} strokeWidth="2" />
    </g>
  )
}

function Arm({ id }) {
  return (
    <g stroke={ink} strokeLinejoin="round" strokeLinecap="round">
      <g data-motion="upper">
        <path d="M-12 13Q-21 -21 6 -23L72 -22L73 23L23 25" fill={enamel} strokeWidth="4" />
        <path
          d="M-11 11L-11 -12Q7 -22 24 -21L70 -20V21L24 23Z"
          stroke="none"
          fill={'url(#' + id + 'arm)'}
        />
        <path d="M14 -18Q41 0 71 -3M27 19L54 12" stroke="#ad6247" strokeWidth="2" fill="none" />
      </g>
      <g data-motion="lower">
        <path
          d="M-14 17C-35 -5 -10 -26 20 -21L88 -13L90 12C48 14 7 35 -14 17Z"
          fill={skin}
          strokeWidth="4"
        />
        <path d="M-17 8Q-5 20 17 14L72 5L81 10Q31 18 7 22Q-7 26 -17 8" fill={shade} stroke="none" />
        <path d="M14 -12L46 -10" strokeWidth="3" stroke="#ffd696" />
        <path d="M18 -22Q25 -15 27 23L5 28Q11 -6 -1 -19Z" fill={enamel} strokeWidth="3.8" />
        <path d="M7 -18Q15 -10 15 23" strokeWidth="3" stroke={red} fill="none" />
        <path d="M37 1l4 4m4 -5 4 4m4 -6 4 4" strokeWidth="1.4" />
      </g>
      <g data-motion="grip">
        <path
          d="M-23 4Q-20 -14 -10 -15L6 -10Q20 -9 17 8L10 17Q-8 26 -21 11"
          fill={shade}
          strokeWidth="3"
        />
        <g data-motion="wand">
          <path
            d="M-27 -4L100 -2V2L-27 4Z"
            strokeWidth="2.5"
            fill="#c3915c"
            vectorEffect="non-scaling-stroke"
          />
          <path d="M-26 -1H99" strokeWidth=".9" stroke="#ffe588" />
        </g>
        <g data-motion="gripCap">
          <path d="M-29 -6L-10 -6V6L-29 6Q-35 0 -29 -6Z" fill={gold} strokeWidth="3" />
        </g>
        <path
          d="M-19 -6C-18 -21 3 -21 9 -15Q17 -10 7 -7L-3 -7Q2 -1 -4 6M4 -6C15 -13 28 0 18 4Q20 12 14 13Q10 24 0 18L-3 13Q-11 10 -6 5Q-11 -4 4 -6Z"
          strokeWidth="3"
          fill={skin}
        />
        <path d="M17 4L3 1M13 12L2 9" strokeWidth="2.3" />
        <path d="M-15 -10L-7 -13" stroke="#ffe3b4" strokeWidth="3" />
      </g>
      <g data-motion="tip">
        <circle r="7" fill={red} strokeWidth="2.5" />
        <circle r="2" cx="-2" cy="-2" stroke="none" fill={enamel} />
      </g>
    </g>
  )
}

const degrees = (radians) => (radians * 180) / Math.PI
function jointPose(nodes, px, py, sway) {
  // The forearm and upper arm form a two-link chain that ends at the handle.
  // Solve for the outside elbow so the cuff follows the hand through each arc.
  const sx = 191,
    sy = 217,
    upper = 76,
    lower = 86
  const hx = 246 + 0.47 * (px - 364) + sway,
    hy = 111 + 0.62 * py + sway
  const dx = hx - sx,
    dy = hy - sy,
    d = Math.min(Math.hypot(dx, dy), upper + lower - 0.01)
  const theta = Math.atan2(dy, dx) + Math.acos((d * d + upper * upper - lower * lower) / (2 * d * upper))
  const ex = sx + upper * Math.cos(theta),
    ey = sy + upper * Math.sin(theta)
  const aim = degrees(Math.atan2(py - hy, px - hx))
  nodes.upper.setAttribute(
    'transform',
    'translate(' + sx + ' ' + sy + ') rotate(' + degrees(theta) + ')',
  )
  nodes.lower.setAttribute(
    'transform',
    'translate(' + ex + ' ' + ey + ') rotate(' + degrees(Math.atan2(hy - ey, hx - ex)) + ')',
  )
  nodes.grip.setAttribute('transform', 'translate(' + hx + ' ' + hy + ') rotate(' + aim * 0.55 + ')')
  nodes.wand.setAttribute(
    'transform',
    'rotate(' + aim * 0.45 + ') scale(' + Math.hypot(py - hy, px - hx) / 100 + ' 1)',
  )
  nodes.gripCap.setAttribute('transform', 'rotate(' + aim * 0.45 + ')')
  nodes.tip.setAttribute('transform', 'translate(' + px + ' ' + py + ')')
}

function perform(svg, params) {
  const nodes = Object.fromEntries(
    Array.from(svg.querySelectorAll('[data-motion]'), (n) => [n.dataset.motion, n]),
  )
  const irises = svg.querySelectorAll('[data-motion=iris]')
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  let [x, y] = params.current.target || [372, 120]
  let start = performance.now(),
    last = 0,
    frame,
    energy = 0,
    onScreen = true
  const animate = (now) => {
    const { status, level, target, quiet } = params.current
    const talking = status === 'playing'
    const still = reduce.matches || status === 'paused'
    const t = still ? 0 : (now - start) * 0.001
    const dt = Math.max(0, Math.min(80, now - last))
    const moving = target && Math.abs(target[0] - x) + Math.abs(target[1] - y) > 0.1
    if (last && !still && !talking && !moving && dt < 33) {
      frame = requestAnimationFrame(animate)
      return
    }
    last = Math.max(last, now)
    energy +=
      ((!still && talking ? level?.current || 0 : 0) - energy) * (still ? 1 : 1 - Math.exp(-dt / 35))
    const breath = still ? 0 : 2.3 * Math.sin(t * 2.5)
    const emphasis = still || !talking ? 0 : Math.sin(t * 7.4) * 1.1 + energy * 3.5
    const blinkTime = (t + 0.48) % 4.36
    const blink = Math.max(0, 1 - Math.abs(blinkTime - 2.16) * 9)
    const winkPhase = (t + (quiet ? 1.55 : 0)) % 8.4
    const wink = still ? 0 : Math.max(0, Math.min(1, (0.24 - Math.abs(winkPhase - 1.85)) * 9))
    const lean = target ? (y - 119) * 0.036 : 0
    nodes.head.setAttribute(
      'transform',
      'translate(0 ' +
        (breath + emphasis * 0.45) +
        ') rotate(' +
        (-4 + breath * 0.55 + emphasis * 0.49 + lean) +
        ' 111 182)',
    )
    nodes.brows.setAttribute('transform', 'translate(0 ' + (-energy * 4 - breath * 0.35) + ')')
    for (const side of ['L', 'R']) {
      const close = side === 'L' ? Math.max(blink, wink) : blink
      nodes['eye' + side].setAttribute('transform', 'scale(1 ' + (1 - close * 0.98) + ')')
      nodes['wink' + side].setAttribute('opacity', close)
    }
    const gaze = target ? Math.min(1.5, Math.max(-2, (y - 118) * 0.025)) : 0
    for (const iris of irises)
      iris.setAttribute('transform', 'translate(' + (target && t % 4 < 3 ? 1 : -1.35) + ' ' + gaze + ')')
    const round = talking ? Math.sin(t * 18.4) * energy : 0
    nodes.mouth.setAttribute(
      'transform',
      'scale(' +
        (1 - Math.max(0, round) * 0.35) +
        ' ' +
        (talking && !still ? 0.12 + energy * 1.07 : 0.63) +
        ')',
    )
    nodes.moustache.setAttribute('transform', 'translate(0 ' + -energy * 2.3 + ')')
    nodes.tie.setAttribute('transform', 'rotate(' + breath * 0.75 + ' 132 224)')
    nodes.comb.setAttribute('transform', 'rotate(' + (4 + breath * 1.1 + emphasis) + ' 30 286)')
    if (target && nodes.upper) {
      const step = still ? 1 : 1 - Math.exp(-dt / 70)
      x += (target[0] - x) * step
      y += (target[1] - y) * step
      jointPose(nodes, x, y, breath + emphasis)
    }
    if (!still && onScreen) frame = requestAnimationFrame(animate)
  }
  const wake = () => {
    cancelAnimationFrame(frame)
    if (onScreen) animate(performance.now())
  }
  const observer = new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting
    wake()
  })
  observer.observe(svg)
  reduce.addEventListener('change', wake)
  wake()
  return {
    wake,
    dispose() {
      observer.disconnect()
      cancelAnimationFrame(frame)
      reduce.removeEventListener('change', wake)
    },
  }
}

export function MontyActor({ target, status = 'idle', level, quiet = false }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '')
  const root = useRef(null),
    params = useRef(null),
    animator = useRef(null)
  params.current = { target, status, level, quiet }
  useLayoutEffect(() => {
    const controller = perform(root.current, params)
    animator.current = controller
    return () => controller.dispose()
  }, [])
  useLayoutEffect(() => {
    animator.current?.wake()
  }, [status, target?.[0], target?.[1]])
  return (
    <svg
      className="montyActor"
      ref={root}
      viewBox={target ? '0 0 600 290' : '0 -10 224 258'}
      aria-hidden="true"
      xmlns="http://www.w3.org/2000/svg"
      stroke="none"
      strokeWidth="0"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <defs>
        <pattern
          id={id + 'stripe'}
          width="14"
          height="12"
          patternTransform="rotate(-10)"
          patternUnits="userSpaceOnUse"
        >
          <path d="M0 0V12M4 0V12" fill="none" stroke={red} strokeWidth="2.3" />
        </pattern>
        <pattern id={id + 'arm'} width="14" height="14" patternUnits="userSpaceOnUse">
          <path d="M0 3H14M0 7H14" stroke={red} strokeWidth="2.2" />
        </pattern>
        <pattern id={id + 'stubble'} width="5" height="4" patternUnits="userSpaceOnUse">
          <circle r=".8" cx="2" cy="2" fill="#813e3a" />
        </pattern>
      </defs>
      {target && <Arm id={id} />}
      <g transform={target ? 'translate(9 18) scale(.94)' : undefined}>
        <Shirt id={id} />
        <Head id={id} />
        <Comb />
      </g>
    </svg>
  )
}
