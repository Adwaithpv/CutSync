import { styles, planFor } from './data.js'
import { noteText } from './hairNotes.js'

// Requirements describe the *pictured* look as a one-visit cut without
// extensions, perms or a change in coverage. They are not measurements.
const lengthOrder = ['unknown', 'buzz', 'short', 'medium', 'long']
const sideOrder = ['unknown', 'close', 'full', 'overEar']
const sweep = ['straight', 'wavy']
const rules = {
  buzz: { length: 'buzz' },
  model: { length: 'short' },
  crop: { length: 'medium', textures: sweep },
  ivy: { length: 'medium', textures: sweep },
  part: { length: 'medium', textures: sweep, density: 'average' },
  spikes: { length: 'medium', textures: sweep, density: 'average' },
  curls: { length: 'medium', textures: ['curly', 'coily'], density: 'average' },
  quiff: { length: 'medium', textures: sweep, density: 'full' },
  slick: { length: 'long', textures: sweep, density: 'average' },
  curtains: { length: 'long', sides: 'full', textures: sweep, density: 'average' },
  wolf: {
    length: 'long',
    sides: 'overEar',
    textures: ['straight', 'wavy', 'curly'],
    density: 'average',
  },
  waves: { length: 'long', sides: 'full', textures: ['wavy'], density: 'average' },
}

export const hairFields = {
  length: [
    'Top & front',
    {
      unknown: 'Unsure',
      buzz: 'Buzzed close',
      short: 'Pinchable',
      medium: 'Can sweep',
      long: 'Brow length +',
    },
  ],
  sides: [
    'Sides',
    { unknown: 'Unsure', close: 'Clipped close', full: 'Full at temples', overEar: 'Over the ears' },
  ],
  texture: [
    'Natural texture',
    { unknown: 'Unsure', straight: 'Straight', wavy: 'Wavy', curly: 'Curly', coily: 'Coily' },
  ],
  density: ['Coverage on top', { unknown: 'Unsure', light: 'Light', average: 'Average', full: 'Full' }],
}
export const demoHair = { length: 'short', sides: 'close', texture: 'straight', density: 'average' }
export function hairProfile(input) {
  return Object.fromEntries(
    Object.entries(hairFields).map(([key, [, values]]) => [
      key,
      typeof input?.[key] === 'string' && Object.hasOwn(values, input[key]) ? input[key] : 'unknown',
    ]),
  )
}

const lengthNeed = {
  short: 'Let the top grow until you can pinch it between your fingers.',
  medium: 'Let the front grow until you can sweep it across.',
  long: 'Let the front reach your brows before shaping this look.',
}
export function assess(hair, style) {
  const h = hairProfile(hair)
  const id = style?.id === 'custom' ? style.closestStyle : style?.id
  const rule = Object.hasOwn(rules, id) ? rules[id] : undefined
  const issues = []
  function add(label, text) {
    issues.push({ label, text })
  }
  if (!rule)
    add(
      'Check fit',
      'A front view alone can’t establish what this reference needs. Check the length and coverage together.',
    )
  else {
    if (h.length === 'unknown')
      add('Check length', 'Check the length at the front before choosing a cut.')
    else if (lengthOrder.indexOf(h.length) < lengthOrder.indexOf(rule.length))
      add('Grow first', lengthNeed[rule.length])
    if (rule.sides && sideOrder.indexOf(h.sides) < sideOrder.indexOf(rule.sides))
      add(
        h.sides === 'unknown' ? 'Check sides' : 'Grow first',
        rule.sides === 'overEar'
          ? 'This shape needs hair over the ears and length at the nape.'
          : 'This shape needs length around the temples.',
      )
    if (rule.textures && !rule.textures.includes(h.texture)) {
      const type = rule.textures.join(' or ')
      add(
        h.texture === 'unknown' ? 'Check texture' : 'Different texture',
        'The pictured finish uses ' + type + ' hair.',
      )
    }
    if (
      rule.density &&
      (h.density === 'unknown' ||
        h.density === 'light' ||
        (rule.density === 'full' && h.density !== 'full'))
    )
      add(
        h.density === 'unknown' ? 'Check coverage' : 'Needs fullness',
        rule.density === 'full'
          ? 'This much lift needs a full front.'
          : 'This shape needs even coverage on top.',
      )
  }
  return {
    ready: !issues.length,
    label: issues[0]?.label || 'Fits now',
    reason: issues.map((i) => i.text).join(' '),
  }
}

export const eligibleStyles = (hair) => styles.filter((style) => assess(hair, style).ready)

const priority = {
  'Surprise me': [
    'curls',
    'waves',
    'curtains',
    'ivy',
    'crop',
    'wolf',
    'part',
    'model',
    'quiff',
    'slick',
    'spikes',
    'buzz',
  ],
  'Low upkeep': [
    'model',
    'crop',
    'buzz',
    'ivy',
    'curls',
    'part',
    'curtains',
    'waves',
    'slick',
    'wolf',
    'quiff',
    'spikes',
  ],
  'More volume': [
    'quiff',
    'curls',
    'waves',
    'spikes',
    'crop',
    'ivy',
    'wolf',
    'curtains',
    'part',
    'model',
    'slick',
    'buzz',
  ],
  'Keep it long': [
    'wolf',
    'curtains',
    'waves',
    'slick',
    'curls',
    'quiff',
    'part',
    'ivy',
    'crop',
    'model',
    'spikes',
    'buzz',
  ],
}
const shapeTie = { Oval: 'crop', Heart: 'curtains', Oblong: 'waves', Round: 'quiff', Square: 'ivy' }

export function shortlist(hair, preference = 'Surprise me', shape) {
  const h = hairProfile(hair)
  const pool = eligibleStyles(h)
  // A request to keep length must never let a second opinion cut it all off.
  const rank = Object.hasOwn(priority, preference) ? priority[preference] : priority['Surprise me']
  const longest = Math.max(...pool.map((s) => lengthOrder.indexOf(rules[s.id].length)))
  function score({ id }) {
    let n = rank.indexOf(id)
    if (shapeTie[shape] === id) n -= 1.5
    if (h.density === 'light' && id === 'crop') n -= 5
    if (h.length === 'long' && rules[id].length === 'long' && preference === 'Surprise me') n -= 4
    if (h.texture === 'coily' && id === 'curls') n -= 3
    return n
  }
  return pool
    .filter(({ id }) => {
      if (preference === 'Keep it long') return lengthOrder.indexOf(rules[id].length) === longest
      if (preference === 'More volume' && pool.length > 1)
        return !['buzz', 'slick'].includes(id) && (pool.length === 2 || id !== 'model')
      return true
    })
    .sort((a, b) => score(a) - score(b))
}

const reasons = {
  buzz: 'A close cut needs very little length. Confirm the guard first, since shorter hair can show more scalp.',
  model:
    'There’s enough length for a short top and tidy sides. Leave a little more at the front for shape.',
  crop: 'The front can already sweep across. A softly shaped crop keeps weight at the hairline.',
  ivy: 'Your front can brush to one side. A light taper keeps the outline tidy.',
  part: 'Your front can sweep across and the length on top can follow your natural part.',
  spikes: 'There’s enough length and coverage to separate a few short tips on top.',
  curls:
    'You have enough length to keep your natural pattern and taper the edges. Check the curl length when dry.',
  quiff:
    'Your front can sweep up and has the fullness to hold this shape with styling. Keep that length.',
  slick: 'The long front can brush back. Try it dry first to see how it sits at the temples.',
  curtains: 'The front reaches your brows and the sides have enough length to frame a centre part.',
  wolf: 'You have length at the front and over the ears. Check the nape before adding layers.',
  waves: 'You have a long front, fuller sides and a natural wave to shape into a fringe.',
}

export function guidance(hair, style, preference = '') {
  const h = hairProfile(hair)
  const fit = assess(h, style)
  const id = style.id === 'custom' ? style.closestStyle : style.id
  const preserve = preference === 'Keep it long'
  const buzz = h.length === 'buzz'
  const light = h.density === 'light'
  const waitingForLift = id === 'model' && preference === 'More volume'
  const maintain =
    buzz ||
    waitingForLift ||
    (preserve && !['curtains', 'wolf', 'waves', 'slick', 'curls', 'quiff'].includes(id))
  const goal = !fit.ready
  const note = []
  const plan = planFor(styles.find((s) => s.id === id) || style)
  let reason = reasons[id] || ''
  if (goal || maintain) {
    Object.assign(plan, { top: 'keep', sides: 'natural', skin: false, fringe: 'keep', neck: 'natural' })
    note.push(goal && fit.label !== 'Grow first' ? 'check' : 'grow')
    if (goal) reason = fit.reason
    else if (buzz)
      reason =
        preference === 'More volume'
          ? 'Your hair is already buzzed close. Keep the length you have. Wait until you can sweep the front across before trying a lifted style.'
          : 'Your hair is already buzzed close. A clean outline will tidy it up while the top grows.'
    else if (waitingForLift && h.length === 'short')
      reason =
        'The top is still short. Keep it growing until the front can lift without exposing the hairline.'
    else
      reason = 'Keep your current length. Check how your hair sits naturally before shaping the front.'
  } else if (light && id !== 'buzz') {
    plan.top = 'keep'
    plan.fringe = 'keep'
    plan.sides = 'natural'
    reason =
      'Keep the weight you have on top and tidy the outline. Cutting shorter could show more scalp.'
  }
  if (light) note.push('light')
  if (!goal && ['curly', 'coily'].includes(h.texture) && !buzz && id !== 'buzz') note.push('curls')
  if (!goal && preference === 'More volume' && !maintain && !light) {
    plan.fringe = 'keep'
    note.push(id === 'quiff' ? 'quiff' : 'volume')
  }
  if (!goal && id === 'wolf') note.push('nape')
  if (!goal && id === 'curtains') note.push('part')
  if (!goal && h.density === 'unknown' && !maintain) note.push('coverage')
  if (!goal && preserve && !maintain) {
    plan.top = 'keep'
    plan.fringe = 'keep'
    note.push('keep')
  }
  plan.note = noteText(note)
  // Avoid filling in light patches or drawing new growth for a tidy-up.
  const original = !goal && (maintain || light || h.density === 'unknown')
  const title =
    !goal && !buzz && (maintain || (light && id !== 'buzz')) ? 'Keep length · tidy edges' : undefined
  return { ...fit, original, title, reason, plan, noteIds: note, preference }
}
