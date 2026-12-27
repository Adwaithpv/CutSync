import express from 'express'
import dotenv from 'dotenv'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { existsSync } from 'node:fs'
import { setTimeout as pause } from 'node:timers/promises'

const dir = fileURLToPath(new URL('../', import.meta.url))
process.chdir(dir)
if (existsSync('.env')) dotenv.config({ path: '.env' })
const port = Number(process.env.PORT || 4811)
const visionPort = Number(process.env.VISION_PORT || 4812)
const vision = 'http://127.0.0.1:' + visionPort
const python =
  process.env.CUTSYNC_PYTHON ||
  path.resolve('.venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python')
const app = express()
const actions = ['consult', 'transcribe', 'speak', 'recommend', 'translate', 'interpret', 'hair-opinion']
let engine,
  ended = false,
  issue = '',
  active = 0
function launch() {
  if (!existsSync(python)) {
    issue = 'Run npm run setup to install the local photo engine.'
    return
  }
  if (!existsSync('vision/app.py')) {
    issue = 'The local photo engine is missing.'
    return
  }
  issue = ''
  engine = spawn(python, ['-m', 'vision.serve', String(visionPort), String(process.pid)], {
    windowsHide: true,
    stdio: ['ignore', 'inherit', 'inherit'],
  })
  engine.on('error', () => {
    issue = 'Cannot start Python. Run npm run setup and restart CutSync.'
  })
  engine.on('exit', () => {
    if (!ended) issue = 'The photo engine stopped. Check port ' + visionPort + ' and restart CutSync.'
  })
}
async function ready() {
  if (issue || !engine) return false
  try {
    return (await fetch(vision + '/health', { signal: AbortSignal.timeout(2000) })).ok
  } catch {
    return false
  }
}
app.disable('x-powered-by')
app.use((req, res, next) => {
  const host = req.hostname.toLowerCase()
  if (!['127.0.0.1', 'localhost', '[::1]'].includes(host))
    return res.status(403).send('Local access only')
  res.set({
    'Referrer-Policy': 'no-referrer',
    'X-Frame-Options': 'DENY',
    'X-Content-Type-Options': 'nosniff',
    'Permissions-Policy': 'camera=(self), microphone=(self)',
  })
  if (req.path.startsWith('/api/')) {
    res.set('Cache-Control', 'no-store')
    if (req.get('origin') && req.get('origin') !== 'http://' + req.get('host'))
      return res.sendStatus(403)
    if (req.method === 'POST' && (!req.is('application/json') || req.get('x-cutsync') !== 'studio'))
      return res.sendStatus(400)
  }
  next()
})
app.get('/api/status', async (req, res) =>
  res.json({ vision: await ready(), issue, cloud: Boolean(process.env.SARVAM_API_KEY) }),
)
app.use('/api', express.json({ limit: '19mb' }))
app.post('/api/:action', async (req, res) => {
  const { action } = req.params
  if (active >= 7)
    return res.status(429).json({ error: 'Several requests are running. Try again shortly.' })
  active++
  try {
    if (action === 'social') {
      const { resolveSocial } = await import('./social.mjs')
      return res.json(await resolveSocial(req.body?.url))
    }
    if (['analyze', 'transfer', 'hair-scan'].includes(action)) {
      if (!(await ready())) {
        for (let i = 0; !issue && i < 25; i++) {
          await pause(350)
          if (await ready()) break
        }
        if (!(await ready()))
          return res
            .status(503)
            .json({ error: issue || 'Photo engine is still starting. Try again shortly.' })
      }
      const r = await fetch(vision + '/' + action, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(req.body),
        signal: AbortSignal.timeout(60000),
      })
      const data = await r.json()
      if (!r.ok)
        return res
          .status(r.status)
          .json({
            error:
              typeof data.detail === 'string'
                ? data.detail
                : data.error || 'Choose a clear front-facing portrait and retry.',
          })
      return res.json(data)
    }
    if (!actions.includes(action)) return res.sendStatus(404)
    const key = req.get('x-sarvam-key')?.trim() || process.env.SARVAM_API_KEY
    if (!key) return res.status(412).json({ error: 'Connect Sarvam in Settings to use this feature.' })
    const { sarvam } = await import('./sarvam.mjs')
    return res.json(await sarvam(action, req.body, key))
  } catch (e) {
    const code = e.status >= 400 && e.status <= 599 ? e.status : 502
    const msg =
      e.name === 'TimeoutError'
        ? 'Request timed out. Please try again.'
        : e.status
          ? e.message
          : 'Could not reach the service. Check your connection and try again.'
    res.status(code).json({ error: msg.slice(0, 300) })
  } finally {
    active--
  }
})
app.use('/api', (e, req, res, next) =>
  res
    .status(400)
    .json({
      error:
        e.type === 'entity.too.large'
          ? 'That file is too large. Try a smaller one.'
          : 'Invalid request.',
    }),
)
if (process.argv.includes('--dev')) {
  const server = await (
    await import('vite')
  ).createServer({
    server: {
      middlewareMode: true,
      fs: { deny: ['**/.env*', '**/.git/**', '**/.venv/**', '**/server/**', '**/vision/**'] },
    },
    appType: 'spa',
  })
  app.use(server.middlewares)
} else {
  app.use(express.static('dist'))
  app.get('/', (req, res) => res.sendFile(path.join(dir, 'dist', 'index.html')))
}
const server = app.listen(port, '127.0.0.1', () => {
  launch()
  const address = 'http://127.0.0.1:' + port
  console.log('CutSync studio  ' + address)
  if (process.argv.includes('--open') && process.platform === 'win32') {
    spawn('explorer.exe', [address], { windowsHide: true, stdio: 'ignore' }).on('error', () =>
      console.log('Open ' + address + ' in a browser.'),
    )
  }
})
server.on('error', (e) => {
  console.error(
    e.code === 'EADDRINUSE' ? 'The studio port is in use. Open http://127.0.0.1:' + port : e.message,
  )
  process.exit(1)
})
function stop() {
  ended = true
  server.close()
  process.exit()
}
process.once('SIGINT', stop)
process.once('SIGTERM', stop)
