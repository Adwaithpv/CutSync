// Records what CutSync says without a key: every fixed line of a plan in four
// languages, and one sample talk at the chair. All replies come from Sarvam and
// are stored as they arrive. Needs SARVAM_API_KEY in .env, and ffmpeg.
//   node studio/voices.mjs          records only what is missing
//   node studio/voices.mjs --talk   records the talk again
//   node studio/voices.mjs --plan   lists the work and sends nothing
import 'dotenv/config'
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { fields, styles } from '../src/data.js'
import { demoHair, guidance, hairProfile } from '../src/hair.js'
import { notes } from '../src/hairNotes.js'
import { localChecks, localLines } from '../src/plan.js'
import { sarvam } from '../server/sarvam.mjs'

const out = 'public/voices/'
const languages = ['en-IN', 'hi-IN', 'kn-IN', 'ta-IN']
const key = process.env.SARVAM_API_KEY?.trim()
const old = existsSync(out + 'index.json') ? JSON.parse(readFileSync(out + 'index.json', 'utf8')) : {}

/** Every line the app can say on its own. */
export function fixedLines(language) {
  const base = { top: 'keep', sides: 'low', skin: false, fringe: 'keep', neck: 'natural' }
  const lines = Object.entries(fields).flatMap(([field, [, values]], i) =>
    Object.keys(values).map(
      (v) => localLines({ ...base, [field]: field === 'skin' ? v === 'true' : v }, language)[i],
    ),
  )
  const column = languages.indexOf(language)
  return [...lines, ...localChecks(language), ...Object.values(notes).map((n) => n[column])]
}

const style = styles.find((s) => s.id === 'buzz')
const plan = guidance(hairProfile(demoHair), style).plan
// Only the words spoken are written here. What was heard, the translation and
// the proposed change are Sarvam's.
const script = [
  {
    role: 'barber',
    lang: 'hi-IN',
    speaker: 'shubh',
    accept: false,
    words: 'साइड में ज़ीरो मशीन लगा दूँ? एकदम साफ़ दिखेगा।',
  },
  {
    role: 'customer',
    lang: 'en-IN',
    speaker: 'rohan',
    accept: true,
    words: 'Please don’t use the zero machine. Keep the sides short only near the ears.',
  },
]

let sent = 0
async function retry(work) {
  for (let wait = 2; ; wait *= 2) {
    try {
      return await work()
    } catch (e) {
      if (![429, 502, 504].includes(e.status) || wait > 16) throw e
      await new Promise((done) => setTimeout(done, wait * 1000))
    }
  }
}
async function speech(text, language, speaker = 'shubh') {
  sent += text.length
  const { audio } = await retry(() => sarvam('speak', { text, lang: language, speaker }, key))
  return audio
}
function store(audio, name) {
  const wav = Buffer.from(audio.slice(audio.indexOf(',') + 1), 'base64')
  // Constant bit rate and no headers, so that clips can be joined in the browser.
  const args = '-v error -y -i - -ac 1 -ar 24000 -b:a 40k -write_xing 0 -id3v2_version 0 -f mp3'
  const made = spawnSync('ffmpeg', [...args.split(' '), out + name], { input: wav })
  if (made.status) throw Error('ffmpeg: ' + (made.stderr || made.error))
  return name
}
const hash = (text) => createHash('sha1').update(text).digest('hex').slice(0, 10)

async function recordTalk() {
  const turns = []
  let current = plan
  for (const [i, { role, lang, speaker, words, accept }] of script.entries()) {
    const to = lang === 'en-IN' ? 'hi-IN' : 'en-IN'
    const audio = await speech(words, lang, speaker)
    const { text: heard } = await retry(() => sarvam('transcribe', { audio, lang }, key))
    const { text } = await retry(() => sarvam('interpret', { text: heard, from: lang, to, role }, key))
    const said = await speech(text, to, speaker)
    const answer = await retry(() =>
      sarvam('consult', { plan: current, style: style.name, text: heard, lang, role }, key),
    )
    const id = hash(words + text)
    turns.push({
      role,
      accept,
      voice: store(audio, `talk-${i + 1}-${id}.mp3`),
      heard,
      translation: { text, lang: to, voice: store(said, `talk-${i + 1}-${id}-to.mp3`) },
      answer,
    })
    if (accept) current = { ...current, ...answer.changes }
    console.log(JSON.stringify(turns.at(-1), null, 1))
  }
  return { style: style.id, plan, barber: 'hi-IN', customer: 'en-IN', turns }
}

if (process.argv[1]?.endsWith('voices.mjs')) {
  const missing = languages.flatMap((language) =>
    [...new Set(fixedLines(language))]
      .filter((text) => !old.voice?.[language]?.[text])
      .map((text) => ({ language, text })),
  )
  const letters = missing.reduce((n, l) => n + l.text.length, 0)
  console.log(missing.length, 'lines to record,', letters, 'characters')
  if (process.argv.includes('--plan')) process.exit()
  if (!key) throw Error('Add SARVAM_API_KEY to .env first.')
  mkdirSync(out, { recursive: true })
  const pack = { made: old.made, voice: {}, talk: old.talk }
  const save = () => writeFileSync(out + 'index.json', JSON.stringify(pack, null, 1) + '\n')
  for (const language of languages) {
    pack.voice[language] = {}
    for (const text of fixedLines(language))
      if (old.voice?.[language]?.[text]) pack.voice[language][text] = old.voice[language][text]
  }
  // The talk first: it needs every service, so a wrong key or setting shows early.
  if (!pack.talk || process.argv.includes('--talk')) {
    pack.talk = await recordTalk()
    pack.made = new Date().toLocaleDateString('en-CA')
    save()
  }
  const queue = [...missing]
  await Promise.all(
    Array.from({ length: 3 }, async () => {
      for (let line; (line = queue.shift()); ) {
        const { language, text } = line
        const name = language.slice(0, 2) + '-' + hash(text) + '.mp3'
        pack.voice[language][text] = store(await speech(text, language), name)
        save()
      }
    }),
  )
  save()
  const used = JSON.stringify(pack)
  for (const name of readdirSync(out))
    if (name.endsWith('.mp3') && !used.includes(name)) unlinkSync(out + name)
  console.log('Spoken characters sent:', sent)
}
