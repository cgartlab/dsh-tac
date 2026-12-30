#!/usr/bin/env node
/**
 * Live smoke check against a *running* DSH web instance, driven through a headless Chromium
 * over the DevTools protocol.
 *
 * Why this exists: the jsdom suite (`npm test`) exercises the plugin's logic against recorded
 * host shapes, but it cannot notice when the real host changes its DOM (0.2 -> 0.3 moved the
 * right-pane marker to `data-rightbar-collapsed`, which no fixture would have caught). This
 * script opens a real instance, presses the real shortcuts, measures the real rectangles and
 * reads the plugin's own log. Run it after every DSH upgrade, or whenever a change touches
 * layout, the board or the HUD.
 *
 * Usage:
 *   node scripts/live-check.mjs --url=http://127.0.0.1:<port>/?token=<token>
 *   npm run live-check -- --url=...
 *
 * Options:
 *   --url=<url>        required; the URL `dsh <profile> --no-open --host 127.0.0.1 --port N` prints
 *   --chrome=<path>    headless Chromium binary; defaults to $CHROME_PATH or the newest
 *                      playwright `chromium_headless_shell-*` in the usual caches
 *   --timeout=<ms>     how long to wait for the plugin to mount (default 25000)
 *   --keep             keep the headless browser's temporary profile directory (for DevTools
 *                      or a failed run); the board screenshot is always written to
 *                      <tmpdir>/dsh-live-check-board.png and its path is printed at the end
 *   --verbose          print the plugin's log tail and the raw measurements
 *
 * Environment: Node >= 22 (global fetch + WebSocket); no npm dependencies. Needs the host to be
 * reachable on localhost. It never touches the user's own profile: start a throwaway one with
 * `dsh <profile> --from-default-profile web`, link this repo into it with
 * `dsh plugin --profile <profile> add link:<repo>`, and point --url at it.
 */
import { spawn } from 'node:child_process'
import { existsSync, readdirSync, rmSync } from 'node:fs'
import { createServer } from 'node:net'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'

const argv = process.argv.slice(2)
const flag = (name) => argv.includes(name)
const option = (name) => {
  const withValue = argv.find((item) => item.startsWith(name + '='))
  if (withValue) return withValue.slice(name.length + 1)
  const index = argv.indexOf(name)
  return index >= 0 && argv[index + 1] && !argv[index + 1].startsWith('--') ? argv[index + 1] : null
}

const url = option('--url')
if (!url) {
  console.error('usage: node scripts/live-check.mjs --url=http://127.0.0.1:<port>/?token=<token>')
  process.exit(2)
}
if (typeof WebSocket !== 'function' || typeof fetch !== 'function') {
  console.error('live-check needs Node >= 22 (global fetch and WebSocket); this is ' + process.version)
  process.exit(2)
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const timeout = Number(option('--timeout') || 25000)
const verbose = flag('--verbose')
const keep = flag('--keep')
const userDataDir = join(tmpdir(), 'dsh-live-check-' + process.pid)

function findChrome() {
  const explicit = option('--chrome') || process.env.CHROME_PATH
  if (explicit && existsSync(explicit)) return explicit
  const roots = [join(homedir(), 'Library/Caches/ms-playwright'), join(homedir(), '.cache/ms-playwright')]
  for (const root of roots) {
    if (!existsSync(root)) continue
    const dirs = readdirSync(root).filter((name) => name.startsWith('chromium_headless_shell-')).sort().reverse()
    for (const dir of dirs) {
      for (const sub of ['chrome-headless-shell-mac-arm64', 'chrome-headless-shell-mac-x64', 'chrome-headless-shell-linux64']) {
        const candidate = join(root, dir, sub, 'chrome-headless-shell')
        if (existsSync(candidate)) return candidate
      }
    }
  }
  return null
}

const freePort = () => new Promise((resolve, reject) => {
  const server = createServer()
  server.once('error', reject)
  server.listen(0, '127.0.0.1', () => {
    const { port } = server.address()
    server.close(() => resolve(port))
  })
})

let screenshotPath = ''
const checks = []
const check = (name, pass, detail) => {
  checks.push({ name, pass: Boolean(pass), detail: detail === undefined ? '' : String(detail) })
  console.log((pass ? 'ok   ' : 'FAIL ') + name + (detail === undefined ? '' : ' — ' + detail))
}

const chromePath = findChrome()
if (!chromePath) {
  console.error('no headless Chromium found; pass --chrome=<path> or set CHROME_PATH')
  process.exit(2)
}

const cdpPort = await freePort()
const chrome = spawn(chromePath, [
  '--headless', '--disable-gpu', '--no-sandbox', '--no-first-run', '--disable-dev-shm-usage',
  '--remote-debugging-port=' + cdpPort, '--user-data-dir=' + userDataDir, 'about:blank'
], { stdio: ['ignore', 'pipe', 'pipe'] })

let ws = null
try {
  const waitForDevtools = async () => {
    for (let attempt = 0; attempt < 150; attempt += 1) {
      try {
        const response = await fetch('http://127.0.0.1:' + cdpPort + '/json/version')
        if (response.ok) return response.json()
      } catch (error) { /* not listening yet */ }
      await sleep(100)
    }
    throw new Error('devtools endpoint did not come up')
  }
  await waitForDevtools()
  const target = await (await fetch('http://127.0.0.1:' + cdpPort + '/json/new?about:blank', { method: 'PUT' })).json()
  ws = new WebSocket(target.webSocketDebuggerUrl)
  let nextId = 0
  const pending = new Map()
  const events = []
  ws.addEventListener('message', (event) => {
    const message = JSON.parse(event.data)
    if (message.id && pending.has(message.id)) {
      pending.get(message.id)(message)
      pending.delete(message.id)
    } else if (message.method) events.push(message)
  })
  await new Promise((resolve, reject) => { ws.addEventListener('open', resolve); ws.addEventListener('error', reject) })
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++nextId
    pending.set(id, (message) => (message.error ? reject(new Error(method + ': ' + message.error.message)) : resolve(message.result)))
    ws.send(JSON.stringify({ id, method, params }))
  })
  const evaluate = async (expression) => {
    const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
    if (result.exceptionDetails) throw new Error('page threw: ' + (result.exceptionDetails.exception?.description || result.exceptionDetails.text || '').split('\n')[0])
    return result.result.value
  }
  const click = async (x, y) => {
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 })
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 })
  }
  const pressOption = async (code, key, virtualKeyCode) => {
    const base = { modifiers: 1, code, key, windowsVirtualKeyCode: virtualKeyCode, nativeVirtualKeyCode: virtualKeyCode }
    await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...base })
    await send('Input.dispatchKeyEvent', { type: 'keyUp', ...base })
  }
  /* One snapshot of everything the checks measure, so each assertion reads the same truth. */
  const snapshot = () => evaluate(`(() => {
    const rect = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), right: Math.round(r.right), left: Math.round(r.left) } }
    const hud = document.querySelector('.pbx-hud')
    const column = document.querySelector('[data-rightbar-col]')
    const sidebar = document.querySelector('[class*="_sidebarCol"]')
    const frames = [...document.querySelectorAll('[data-rightbar-collapsed], [class*="_frame"]')].slice(0, 4)
    const fullscreen = Boolean(document.querySelector('[data-sidebar-right-panel="fullscreen"], [data-rightbar-fullscreen]'))
    const hub = hud && column ? { hud: hud.getBoundingClientRect(), column: column.getBoundingClientRect() } : null
    return {
      hud: hud ? { className: hud.className, rect: rect(hud), style: hud.getAttribute('style') } : null,
      column: rect(column),
      sidebar: rect(sidebar),
      panelExpanded: frames.length ? !frames[0].hasAttribute('data-rightbar-collapsed') : null,
      fullscreen,
      capsuleTitle: document.querySelector('.pbx-capsule')?.getAttribute('title') ?? null,
      headerClusters: document.querySelectorAll('.pbx-nav, .pbx-navMoreWrap').length,
      palette: Boolean(document.querySelector('.pbx-palette')),
      overlap: hub && hub.column.width >= 40 ? !(hub.hud.right <= hub.column.left || hub.hud.left >= hub.column.right) : false
    }
  })()`)

  await send('Page.enable')
  await send('Runtime.enable')
  await send('Emulation.setDeviceMetricsOverride', { width: 1680, height: 1000, deviceScaleFactor: 1, mobile: false })
  await send('Page.navigate', { url })

  /* Wait for the plugin to mount; dismiss the host's "Preview Notice"-style modal if it shows up,
     because a modal deliberately swallows every shortcut. */
  let mounted = null
  for (let elapsed = 0; elapsed < timeout; elapsed += 500) {
    await sleep(500)
    mounted = await evaluate(`(() => { const notice = [...document.querySelectorAll('button')].find((b) => /^(Continue|继续|Got it|知道了)$/i.test((b.textContent || '').trim())); return { plugin: Boolean(document.querySelector('.pbx-hud')), notice: notice ? true : false } })()`)
    if (mounted.notice) {
      const point = await evaluate(`(() => { const el = [...document.querySelectorAll('button')].find((b) => /^(Continue|继续|Got it|知道了)$/i.test((b.textContent || '').trim())); if (!el) return null; const r = el.getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) } })()`)
      if (point) await click(point.x, point.y)
      await sleep(600)
    }
    if (mounted.plugin) break
  }
  await sleep(2500)

  /* --- mount --- */
  const initial = await snapshot()
  check('plugin mounted', initial.hud && initial.headerClusters > 0, initial.hud ? 'hud + ' + initial.headerClusters + ' header cluster(s)' : 'no .pbx-hud')
  check('board capsule advertises the board shortcuts', initial.capsuleTitle && /N/.test(initial.capsuleTitle) && /B/.test(initial.capsuleTitle) && /V/.test(initial.capsuleTitle), initial.capsuleTitle)

  /* --- narrow board: open, then close --- */
  await pressOption('KeyN', 'n', 78)
  await sleep(2800)
  const narrow = await snapshot()
  check('Alt+N opens the 380px board column', narrow.column && Math.abs(narrow.column.w - 380) <= 6, narrow.column && narrow.column.w + 'px')
  check('the frame reads as expanded while the column is open', narrow.panelExpanded === true, 'data-rightbar-collapsed ' + (narrow.panelExpanded === true ? 'absent' : 'present'))
  check('the floating pill yields left of the board column', narrow.hud && !narrow.overlap && /moved/.test(narrow.hud.className), narrow.hud ? narrow.hud.className + ' x=' + narrow.hud.rect.x + ' col.left=' + narrow.column.left : 'no hud')
  await pressOption('KeyN', 'n', 78)
  await sleep(2600)
  const closed = await snapshot()
  /* After the board closes the HUD rests on whatever surface is left: an expanded native sidebar
     claims it (0.6.12 tucked a tab flush with that column's right edge; 0.6.13 made the collapsed
     state a light bar there), otherwise it returns to its default anchor. */
  const sidebarOpen = Boolean(closed.sidebar && closed.sidebar.w >= 60)
  const atSidebarEdge = Boolean(closed.hud && /collapsed/.test(closed.hud.className) && sidebarOpen && Math.abs(closed.hud.rect.x - closed.sidebar.right) <= 2)
  const backAtAnchor = Boolean(closed.hud && /default/.test(closed.hud.className) && !closed.overlap)
  check('Alt+N again closes the column and the pill rests where the sidebar leaves it', closed.column && closed.column.w < 40 && closed.hud && closed.overlap === false && (atSidebarEdge || backAtAnchor), closed.hud ? closed.hud.className + ' x=' + closed.hud.rect.x + (sidebarOpen ? ' sidebar.right=' + closed.sidebar.right : '') : 'no hud')

  /* --- half board --- */
  await pressOption('KeyB', 'b', 66)
  await sleep(2800)
  const half = await snapshot()
  check('Alt+B opens the 840px board column', half.column && Math.abs(half.column.w - 840) <= 6, half.column && half.column.w + 'px')
  check('the pill still clears the wider column', half.hud && !half.overlap && /moved/.test(half.hud.className), half.hud ? 'x=' + half.hud.rect.x + ' col.left=' + half.column.left : 'no hud')
  await pressOption('KeyB', 'b', 66)
  await sleep(2400)

  /* --- fullscreen board --- */
  await pressOption('KeyV', 'v', 86)
  await sleep(3000)
  const full = await snapshot()
  check('Alt+V presents the board fullscreen', full.fullscreen, 'fullscreen marker ' + (full.fullscreen ? 'present' : 'missing'))
  check('a fullscreen board parks the pill out of the way', full.hud && /moved/.test(full.hud.className) && full.hud.rect.x <= 40, full.hud ? full.hud.className + ' x=' + full.hud.rect.x + ' y=' + full.hud.rect.y : 'no hud')
  /* Always leave the fullscreen frame behind: it is the one artifact that shows whether the
     board actually painted, and gating it on --keep meant the flag described as "keep the
     screenshot" was the one run that did not write one. */
  try {
    const shot = await send('Page.captureScreenshot', { format: 'png' })
    const { writeFileSync } = await import('node:fs')
    screenshotPath = join(tmpdir(), 'dsh-live-check-board.png')
    writeFileSync(screenshotPath, Buffer.from(shot.data, 'base64'))
  } catch (error) { /* screenshots are a convenience */ }
  await pressOption('KeyV', 'v', 86)
  await sleep(2400)

  /* --- palette --- */
  await pressOption('KeyK', 'k', 75)
  await sleep(1400)
  const paletteOpen = await snapshot()
  check('Alt+K opens the command palette', paletteOpen.palette === true, String(paletteOpen.palette))
  await pressOption('KeyK', 'k', 75)
  await sleep(1200)
  const paletteClosed = await snapshot()
  check('Alt+K closes it again', paletteClosed.palette === false, String(paletteClosed.palette))

  /* --- console + plugin log --- */
  const messages = []
  for (const event of events) {
    if (event.method === 'Runtime.exceptionThrown') messages.push('exception ' + String(event.params.exceptionDetails.exception?.description || '').split('\n')[0])
    if (event.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(event.params.type)) messages.push(event.params.type + ' ' + event.params.args.map((arg) => arg.value ?? arg.description ?? arg.type).join(' ').split('\n')[0])
  }
  const unique = [...new Set(messages)]
  check('no console errors or warnings', unique.length === 0, unique.slice(0, 3).join(' | '))

  const log = await evaluate(`(() => { try { const raw = localStorage.getItem('pbx.logs.v1'); if (!raw) return []; return (JSON.parse(raw).entries || []).slice(-40) } catch (error) { return [] } })()`)
  const toggles = log.filter((entry) => entry.scope === 'board' && entry.message === 'toggle')
  const concealed = log.filter((entry) => entry.message === 'close-concealed')
  check('board toggles are logged with panelFlag', toggles.length > 0 && toggles.every((entry) => typeof (entry.data || {}).panelFlag === 'boolean'), toggles.length + ' toggle(s)')
  check('concealed closures are logged at info', concealed.length > 0 && concealed.every((entry) => entry.level === 'info'), concealed.map((entry) => entry.level + ' colW=' + (entry.data || {}).columnWidth).join(', '))

  if (verbose) {
    console.log('\nmeasurements:')
    for (const [name, snap] of Object.entries({ initial, narrow, closed, half, full, paletteOpen, paletteClosed })) {
      console.log('  ' + name + ': ' + JSON.stringify({ hud: snap.hud && { className: snap.hud.className, x: snap.hud.rect.x, style: snap.hud.style }, column: snap.column && { w: snap.column.w, left: snap.column.left }, overlap: snap.overlap, fullscreen: snap.fullscreen, panelExpanded: snap.panelExpanded }))
    }
    console.log('\nplugin log tail:')
    for (const entry of log) console.log('  ' + [entry.level, entry.scope, entry.message, JSON.stringify(entry.data || {})].join(' ').slice(0, 160))
  }
} catch (error) {
  check('live check completed', false, error.message)
} finally {
  try { ws?.close() } catch (error) { /* ignore */ }
  try { chrome.kill('SIGKILL') } catch (error) { /* ignore */ }
  if (!keep) { try { rmSync(userDataDir, { recursive: true, force: true }) } catch (error) { /* ignore */ } }
}

const failed = checks.filter((item) => !item.pass)
if (screenshotPath) console.log('screenshot: ' + screenshotPath)
console.log('\n' + (failed.length ? 'FAILED: ' + failed.length + ' of ' + checks.length + ' checks' : 'all ' + checks.length + ' live checks passed'))
process.exit(failed.length ? 1 : 0)
