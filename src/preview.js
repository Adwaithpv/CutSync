import { defaultFit, inline, loadImage, request, styles } from './data'
import { asset } from './runtime'

export const demo = styles.find((style) => style.id === 'model').src

const sampleImage = (style) => asset('previews/' + style.id + '.png')
const protectedImage = (preview) =>
  preview?.changedProtected === 0 && preview.image?.startsWith('data:image/png;base64,')

// A saved cut may include a manual fit or an edited plan. Reuse it only for
// the same reference, and never reuse a sample render on an uploaded portrait.
export function currentPreview(cut, style, preference) {
  if (cut.style?.id !== style.id || cut.style.src !== style.src) return null
  if (!cut.appliedHair || Object.keys(cut.appliedHair).some((k) => cut.appliedHair[k] !== cut.hair?.[k]))
    return null
  if (preference && cut.advice?.preference !== preference) return null
  if (cut.preview?.original && cut.preview.image === cut.source) return cut.preview
  const sample =
    cut.source === demo && style.id !== 'custom' && cut.preview?.image === sampleImage(style)
  return sample || protectedImage(cut.preview) ? cut.preview : null
}

export async function renderPreview(source, style, adjust, signal, original = false) {
  if (original) return { image: source, original: true }
  let preview
  if (
    source === demo &&
    style.id !== 'custom' &&
    Object.keys(defaultFit).every((k) => adjust[k] === defaultFit[k])
  ) {
    preview = { image: sampleImage(style) }
  } else {
    const [portrait, reference] = await Promise.all([inline(source, signal), inline(style.src, signal)])
    preview = await request('transfer', { source: portrait, reference, ...adjust }, undefined, signal)
    if (preview.changedProtected !== 0) throw Error('Face check failed. Try a different photo.')
    if (!protectedImage(preview)) throw Error('No haircut preview was returned. Please try again.')
  }
  await loadImage(preview.image).catch(() => {
    throw Error('The haircut preview couldn’t be opened. Please try again.')
  })
  return preview
}
