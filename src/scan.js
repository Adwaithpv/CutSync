import { eligibleStyles, hairFields, hairProfile } from './hair.js'

const keys = Object.keys(hairFields)
const trusted = (result, key) => ['medium', 'high'].includes(result?.confidence?.[key])
const order = {
  length: ['buzz', 'short', 'medium', 'long'],
  sides: ['close', 'full', 'overEar'],
  density: ['light', 'average', 'full'],
}

// Allow corroboration or a missing observation from the second view of the
// data. A provider may never upgrade a clear short cut or add coverage.
export function readScan(local, opinion) {
  if (!local?.hair || !local?.confidence)
    throw Error('The scan was incomplete. Retry or enter your details manually.')
  const a = hairProfile(local.hair)
  const b = hairProfile(opinion?.hair)
  const hair = {},
    confidence = {},
    conflicts = []
  for (const key of keys) {
    const first = trusted(local, key) ? a[key] : 'unknown'
    const second = trusted(opinion, key) ? b[key] : 'unknown'
    let value = first,
      level = local.confidence[key]
    if (second !== 'unknown') {
      const scale = order[key]
      if (
        first === 'unknown' &&
        a[key] !== 'unknown' &&
        scale &&
        scale.indexOf(a[key]) < scale.indexOf(second)
      ) {
        // Even a weak indication of a close cut needs a human check before
        // a more generous second opinion can unlock longer styles.
        conflicts.push(key)
      } else if (first === 'unknown') {
        value = second
        level = 'medium'
      } else if (first !== second) {
        conflicts.push(key)
        value = scale ? scale[Math.min(scale.indexOf(first), scale.indexOf(second))] : 'unknown'
        level = 'medium'
      }
    }
    hair[key] = value
    confidence[key] = value === 'unknown' ? 'low' : level
  }
  if (hair.length === 'buzz' || (hair.length === 'unknown' && a.length === 'buzz')) {
    hair.texture = 'unknown'
    confidence.texture = 'low'
  }
  return { hair, confidence, conflicts, method: opinion ? 'Local + Sarvam' : 'Local' }
}

export function reviewTip(hair) {
  if (hair.length === 'unknown')
    return 'I need help with the top length. Check how far your dry hair reaches when you let it fall forward.'
  if (hair.length === 'buzz')
    return 'A tidy-up fits this length. I’ll leave out styles that need more hair to shape.'
  if (hair.density === 'light')
    return 'I’ll keep weight on top and skip styles that need fuller coverage.'
  if (hair.density === 'unknown')
    return 'Check how much scalp shows at the crown in even light. I’ll skip cuts that need more coverage until then.'
  if (hair.texture === 'unknown')
    return 'Check how your hair dries naturally. You can leave texture unsure for cuts that work with any pattern.'
  if (hair.sides === 'unknown')
    return 'Check how far the sides fall over your ears. That helps me choose cuts with longer sides.'
  return (
    'I found ' +
    eligibleStyles(hair).length +
    ' cuts that fit these estimates. You can change any detail before choosing one.'
  )
}

// The result is an editable draft until the user accepts it. Neither the
// returned profile nor the saved cut should retain the two temporary photos.
export function reviewScan(scan, overrides = {}) {
  const hair = hairProfile({ ...scan.hair, ...overrides })
  const manual = keys.filter((key) => Object.hasOwn(overrides, key))
  const confidence = { ...scan.confidence }
  for (const key of manual) confidence[key] = 'manual'
  const uncertain = keys.filter((key) => hair[key] === 'unknown')
  let evidence = 'Estimated from three angles.'
  if (manual.length) evidence += ' Your edits are included.'
  if (uncertain.length)
    evidence +=
      ' Check ' +
      new Intl.ListFormat('en').format(uncertain.map((key) => hairFields[key][0].toLowerCase())) +
      '.'
  return { hair, manual, evidence, scan: { confidence, method: scan.method } }
}
