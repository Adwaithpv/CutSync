// What the customer in the chair is wearing on their head. Lengths are in
// metres. A look starts from the hair the person has today or from a cut in
// the library, and then follows every line of the barber plan.

const fades = {
  // Heights above the eyes: clipped below the first, full from the second.
  natural: [-0.08, -0.05],
  low: [-0.012, 0.03],
  mid: [0.012, 0.062],
  high: [0.04, 0.092],
}
const base = {
  comb: 'forward',
  top: 0.03,
  fringe: 0.03,
  side: 0.02,
  lift: 0.012,
  front: 0.004,
  flank: 0.008,
  stand: 0,
  wave: 0.0015,
  pitch: 0.06,
  coil: 0,
  gather: 0.5,
  messy: 0.2,
  fade: fades.natural,
  guard: 0.004,
  neck: 'natural',
  cover: 1,
  // How far hair may hang below the hairline, by area.
  drop: { front: 0, temple: 0, ear: 0, back: 0 },
}

const cuts = {
  buzz: {
    top: 0.006,
    fringe: 0.006,
    side: 0.004,
    lift: 0.0035,
    front: 0,
    flank: 0.002,
    gather: 0,
    messy: 0.1,
    stand: 0.55,
  },
  model: {
    top: 0.016,
    fringe: 0.014,
    side: 0.008,
    lift: 0.008,
    front: 0.004,
    flank: 0.004,
    gather: 0.25,
    messy: 0.25,
    stand: 0.45,
  },
  crop: {
    top: 0.036,
    fringe: 0.036,
    side: 0.012,
    lift: 0.017,
    front: 0.004,
    flank: 0.006,
    gather: 0.8,
    messy: 0.55,
    wave: 0.004,
    stand: 0.12,
    drop: { front: 0.024, temple: 0.008, ear: 0, back: 0 },
  },
  ivy: {
    comb: 'part',
    part: -0.32,
    top: 0.04,
    fringe: 0.045,
    side: 0.012,
    lift: 0.014,
    front: 0.012,
    flank: 0.006,
    gather: 0.6,
    wave: 0.0015,
  },
  part: {
    comb: 'part',
    part: -0.4,
    top: 0.065,
    fringe: 0.075,
    side: 0.018,
    lift: 0.019,
    front: 0.012,
    flank: 0.008,
    gather: 0.75,
    wave: 0.002,
  },
  spikes: {
    comb: 'up',
    top: 0.042,
    fringe: 0.045,
    side: 0.009,
    lift: 0.014,
    front: 0.008,
    flank: 0.004,
    gather: 0.95,
    messy: 0.35,
    stand: 0.68,
    wave: 0.0008,
  },
  curls: {
    comb: 'mop',
    top: 0.07,
    fringe: 0.07,
    side: 0.02,
    lift: 0.034,
    front: 0.012,
    flank: 0.011,
    coil: 0.0075,
    pitch: 0.03,
    wave: 0.004,
    gather: 0.86,
    messy: 0.6,
    drop: { front: 0.022, temple: 0.008, ear: 0.004, back: 0.004 },
  },
  quiff: {
    comb: 'up',
    top: 0.085,
    fringe: 0.1,
    side: 0.014,
    lift: 0.024,
    front: 0.032,
    flank: 0.007,
    gather: 0.75,
    messy: 0.18,
    wave: 0.004,
    stand: 0.16,
  },
  slick: {
    comb: 'back',
    top: 0.11,
    fringe: 0.12,
    side: 0.028,
    lift: 0.014,
    front: 0.006,
    flank: 0.007,
    gather: 0.7,
    messy: 0.04,
    wave: 0.0008,
    drop: { front: 0, temple: 0, ear: 0, back: 0.012 },
  },
  curtains: {
    comb: 'part',
    part: 0,
    top: 0.14,
    fringe: 0.135,
    side: 0.06,
    lift: 0.024,
    front: 0.014,
    flank: 0.019,
    gather: 0.82,
    wave: 0.0055,
    pitch: 0.09,
    drop: { front: 0.012, temple: 0.075, ear: 0.05, back: 0.03 },
  },
  waves: {
    comb: 'part',
    part: -0.2,
    sweep: 0.75,
    top: 0.12,
    fringe: 0.11,
    side: 0.055,
    lift: 0.029,
    front: 0.008,
    flank: 0.02,
    gather: 0.88,
    wave: 0.0085,
    pitch: 0.055,
    messy: 0.35,
    drop: { front: 0.042, temple: 0.055, ear: 0.045, back: 0.03 },
  },
  wolf: {
    comb: 'mop',
    top: 0.1,
    fringe: 0.075,
    side: 0.1,
    lift: 0.033,
    front: 0.006,
    flank: 0.021,
    gather: 0.88,
    wave: 0.006,
    pitch: 0.075,
    messy: 0.5,
    drop: { front: 0.03, temple: 0.06, ear: 0.08, back: 0.105 },
  },
}
// Plan defaults that each picture in the library already shows.
const top = { keep: 1, trim: 0.82, short: 0.48 }

const today = {
  unknown: 'medium',
  buzz: { top: 0.006, fringe: 0.006, lift: 0.0035, front: 0, stand: 0.5, gather: 0 },
  short: { top: 0.02, fringe: 0.018, lift: 0.01, front: 0.003, stand: 0.35, gather: 0.35, messy: 0.35 },
  medium: {
    comb: 'mop',
    top: 0.062,
    fringe: 0.06,
    lift: 0.022,
    front: 0.008,
    gather: 0.7,
    messy: 0.5,
    drop: { front: 0.018, temple: 0.012, ear: 0, back: 0.004 },
  },
  long: {
    comb: 'mop',
    top: 0.105,
    fringe: 0.1,
    lift: 0.028,
    front: 0.006,
    gather: 0.75,
    messy: 0.5,
    drop: { front: 0.04, temple: 0.045, ear: 0.01, back: 0.02 },
  },
}
const flanks = {
  unknown: { side: 0.022, flank: 0.01 },
  close: { side: 0.007, flank: 0.003 },
  full: { side: 0.03, flank: 0.013 },
  overEar: { side: 0.075, flank: 0.02 },
}

function texture(look, kind) {
  const room = Math.min(1, look.top / 0.05)
  if (kind === 'wavy') return { ...look, wave: Math.max(look.wave, 0.007 * room), pitch: 0.055 }
  if (kind === 'curly')
    return {
      ...look,
      wave: 0.004 * room,
      coil: 0.0075 * room,
      pitch: 0.03,
      lift: look.lift * 1.25 + 0.002,
    }
  if (kind === 'coily')
    return {
      ...look,
      coil: 0.0036,
      pitch: 0.011,
      wave: 0.001,
      lift: look.lift * 1.3 + 0.003,
      stand: Math.max(0.45, look.stand),
      gather: 0.9,
    }
  return look
}

/** The hair described in "Your hair today". */
export function currentLook(hair = {}) {
  const found = today[hair.length] || today.medium
  const length = typeof found === 'string' ? today[found] : found
  const sides = flanks[hair.sides] || flanks.unknown
  const look = { ...base, ...length, ...sides }
  look.drop = { ...base.drop, ...length.drop }
  // Hair on the sides is never longer than an even all-over cut.
  if (hair.length === 'buzz') look.side = Math.min(look.side, 0.007)
  if (hair.sides === 'overEar') look.drop = { ...look.drop, temple: 0.04, ear: 0.05, back: 0.05 }
  look.cover = hair.density === 'light' ? 0.5 : hair.density === 'full' ? 1 : 0.92
  return texture(look, hair.texture)
}

const known = (style) => {
  const id = style?.id === 'custom' ? style.closestStyle : style?.id
  return Object.hasOwn(cuts, id || '') ? id : null
}

/** A cut from the library, as pictured. */
export function styleLook(style, hair) {
  const id = known(style)
  if (!id) return currentLook(hair)
  const look = { ...base, ...cuts[id] }
  look.drop = { ...base.drop, ...cuts[id].drop }
  look.fade = fades[style.sides] || fades.natural
  look.neck = style.neck || 'natural'
  if (hair?.density === 'light') look.cover = 0.6
  return ['curly', 'coily'].includes(hair?.texture) && !['buzz', 'curls'].includes(id)
    ? texture(look, hair.texture)
    : look
}

/** Follow the plan: `pictured` is the plan that belongs to the starting look. */
export function planLook(look, plan, pictured) {
  if (!plan) return look
  const next = { ...look, drop: { ...look.drop } }
  const ratio = (key, scale) => (scale[plan[key]] ?? 1) / (scale[pictured?.[key]] ?? 1)
  next.top *= ratio('top', top)
  next.lift *= Math.max(0.5, ratio('top', top))
  next.fade = fades[plan.sides] || fades.natural
  if (plan.sides !== 'natural') {
    next.drop.ear = 0
    next.drop.temple = Math.min(next.drop.temple, 0.02)
  }
  next.guard = plan.skin ? 0.0004 : look.guard
  if (plan.fringe !== pictured?.fringe) {
    if (plan.fringe === 'off') {
      next.drop.front = 0
      next.fringe = Math.min(next.fringe, 0.05)
      if (['forward', 'mop'].includes(next.comb)) next.comb = 'up'
      next.front += 0.006
    } else if (plan.fringe === 'trim') {
      next.fringe *= 0.75
      next.drop.front = Math.min(next.drop.front * 0.6, 0.02)
    } else {
      next.fringe *= 1.2
      next.drop.front = Math.max(next.drop.front, 0.012)
    }
  }
  next.neck = plan.neck
  return next
}

/** Pick the look for this point in the visit. */
export function lookFor({ cut, page, hover }) {
  const hair = cut.hair
  if (hover && page === 'style') return styleLook(hover, hair)
  if (!cut.style || !cut.preview || page === 'style' || page === 'photo') return currentLook(hair)
  const { advice, style, plan } = cut
  // A goal picture is for inspiration. The barber keeps today's length.
  if (page === 'barber' || page === 'saved' || advice?.original) {
    if (advice?.original || advice?.ready === false)
      return planLook(currentLook(cut.appliedHair || hair), plan, { top: 'keep', fringe: 'keep' })
    return planLook(styleLook(style, cut.appliedHair || hair), plan, advice?.plan || style)
  }
  return styleLook(style, cut.appliedHair || hair)
}
