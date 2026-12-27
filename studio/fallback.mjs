// Renders the live scene to public/salon/cast.webp and cast.webm, which stand
// in while it loads and on browsers without WebGL 2. Needs ffmpeg and Chrome.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'

const FPS = 20
const LOOP = 132 // one pass of the haircut, 6.6 seconds
const BLEND = 8
const dir = mkdtempSync(join(process.env.CUTSYNC_RENDER_DIR || tmpdir(), 'cast-'))
const server = await createServer({ server: { host: '127.0.0.1', port: 5199 }, logLevel: 'error' })
let browser
try {
  await server.listen()
  browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 800, height: 800 }, deviceScaleFactor: 1 })
  page.on('pageerror', (e) => console.error(e.message))
  await page.route('**/stage', (r) =>
    r.fulfill({
      contentType: 'text/html',
      body: '<body style="margin:0"><div class="shopScene" data-close="false"><canvas style="width:800px;height:800px"></canvas></div>',
    }),
  )
  await page.goto(server.resolvedUrls.local[0] + 'stage')
  await page.evaluate(async (fps) => {
    // Step the clock by hand, so that slow computers render the same film.
    let now = 0,
      next
    window.requestAnimationFrame = (fn) => ((next = fn), 1)
    window.cancelAnimationFrame = () => {}
    performance.now = () => now
    const { mountStudio } = await import('/src/Studio3D.js')
    const canvas = document.querySelector('canvas')
    await mountStudio(
      canvas,
      () => {},
      () => {},
    )
    await new Promise((r) => setTimeout(r, 300))
    window.shoot = () => {
      const run = next
      now += 1000 / fps
      run(now)
      return canvas.toDataURL('image/png').split(',')[1]
    }
  }, FPS)
  for (let i = 0; i < LOOP + BLEND; i++)
    writeFileSync(
      join(dir, String(i).padStart(3, '0') + '.png'),
      Buffer.from(await page.evaluate(() => window.shoot()), 'base64'),
    )
} finally {
  await browser?.close()
  await server.close()
}
const ffmpeg = (...args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args], { stdio: 'inherit' })
const input = ['-framerate', String(FPS), '-i', join(dir, '%03d.png')]
ffmpeg('-i', join(dir, '000.png'), '-c:v', 'libwebp', '-quality', '86', 'public/salon/cast.webp')
// The end of the film fades into its beginning.
ffmpeg(
  ...input,
  '-filter_complex',
  `[0]format=yuva420p,split[a][b];[a]trim=start_frame=${BLEND}:end_frame=${LOOP + BLEND},setpts=PTS-STARTPTS[main];` +
    `[b]trim=end_frame=${BLEND},setpts=PTS-STARTPTS[head];[main][head]xfade=transition=fade:duration=${BLEND / FPS}:offset=${(LOOP - BLEND) / FPS}`,
  ...[
    '-c:v',
    'libvpx-vp9',
    '-pix_fmt',
    'yuva420p',
    '-crf',
    '30',
    '-b:v',
    '0',
    '-row-mt',
    '1',
    '-cpu-used',
    '3',
    '-an',
  ],
  'public/salon/cast.webm',
)
console.log('frames kept in', dir)
