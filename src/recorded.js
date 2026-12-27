import { useEffect, useState } from 'react'
import { asset } from './runtime.js'

// The fixed lines of a plan and one sample talk, spoken and answered by Sarvam
// and recorded once with studio/voices.mjs. They play without a key, and
// without a signal once the phone has them.
let pack = null
let loading = null
const clips = new Map()
const joined = new Map()

export function loadPack() {
  loading ??= fetch(asset('voices/index.json'))
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null)
    .then((data) => {
      pack = data
      // Try again later if this was only a poor signal.
      if (!data) loading = null
      return data
    })
  return loading
}

export function usePack() {
  const [ready, set] = useState(pack)
  useEffect(() => {
    let gone = false
    loadPack().then((data) => !gone && set(data))
    return () => {
      gone = true
    }
  }, [])
  return ready
}

/** The recordings that say `text`, or null if any part of it was never
 * recorded. A plan is read as one text, so it is split into its known lines. */
export function pieces(text, language, from = pack) {
  const voice = from?.voice?.[language]
  let rest = text?.trim()
  if (!voice || !rest) return null
  const lines = Object.keys(voice).sort((a, b) => b.length - a.length)
  const files = []
  while (rest) {
    const line = lines.find((l) => rest === l || rest.startsWith(l + ' '))
    if (!line) return null
    files.push(voice[line])
    rest = rest.slice(line.length).trim()
  }
  return files
}

function file(name) {
  if (!clips.has(name)) {
    const data = fetch(asset('voices/' + name)).then((r) => {
      if (!r.ok) throw Error('Recording unavailable.')
      return r.arrayBuffer()
    })
    data.catch(() => clips.delete(name))
    clips.set(name, data)
  }
  return clips.get(name)
}

/** One playable clip. MP3 frames can simply follow each other. */
export async function openClip(names) {
  const id = [names].flat().join()
  if (!joined.has(id)) {
    const blob = new Blob(await Promise.all(id.split(',').map(file)), { type: 'audio/mpeg' })
    joined.set(id, { blob, audio: URL.createObjectURL(blob) })
  }
  return joined.get(id)
}

/** Fetch what a barber may want to hear before the signal gets worse. */
export async function warm(texts, language) {
  await loadPack()
  for (const text of texts)
    for (const name of pieces(text, language) || []) await file(name).catch(() => {})
}
