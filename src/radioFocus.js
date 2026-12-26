import { useLayoutEffect } from 'react'

// Multiple independent players and the microphone can overlap. Don't bring
// the radio back until the last one has released its audio focus.
const listeners = new Set()
let active = 0
export function watchStudioAudio(fn) {
  listeners.add(fn)
  fn(active > 0)
  return () => listeners.delete(fn)
}
export function useQuietRadio(quiet) {
  useLayoutEffect(() => {
    if (!quiet) return
    if (++active === 1) listeners.forEach((fn) => fn(true))
    return () => {
      if (--active === 0) listeners.forEach((fn) => fn(false))
    }
  }, [quiet])
}
