// Looks for UI problems that can be measured against Apple's Human Interface Guidelines.
//   npm run ui:audit            the app, on every screen below, on desktop and phone, light and dark
//   npm run ui:audit -- <url>   any other page, as it opens
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { build, preview } from 'vite'
import { inspect } from './checks.mjs'

const GUIDELINES = 'https://developer.apple.com/design/human-interface-guidelines'
const PAGES = {
  'control size': 'accessibility#Mobility',
  'text size': 'typography#Ensuring-legibility',
  contrast: 'accessibility#Vision',
  label: 'accessibility#Mobility',
  keyboard: 'keyboards',
  layout: 'layout',
  truncation: 'typography#Supporting-Dynamic-Type',
  'prominent buttons': 'buttons#Style',
  'reduce motion': 'motion',
}
// Sizes from the guidelines, in points; a CSS pixel is taken as a point. Desktop: macOS. Phone: iOS.
const DEVICES = [
  {
    name: 'desktop',
    width: 1440,
    height: 900,
    control: { default: 28, minimum: 20 },
    text: { minimum: 10 },
  },
  {
    name: 'phone',
    width: 390,
    height: 844,
    control: { default: 44, minimum: 28 },
    text: { minimum: 11 },
  },
]
// Each screen is the list of buttons that lead to it from a fresh start.
const SCREENS = {
  replay: ['Last move'],
  train: ['Train'],
  edit: ['Edit', 'Stockfish advice', 'Engine settings'],
  explore: ['Explore', 'Evaluation bar'],
  'add dialog': ['Add first move'],
  'delete dialog': ['Delete e4'],
  'library dialog': ['New'],
}
const BROWSERS = [
  process.env.CHROME_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
]

const folder = mkdtempSync(join(tmpdir(), 'ui-audit-'))
const cleanups = [() => rmSync(folder, { recursive: true, force: true, maxRetries: 5 })]

async function serveApp() {
  const outDir = join(folder, 'app')
  const options = { mode: 'web', logLevel: 'error', build: { outDir } }
  await build(options)
  const server = await preview({ ...options, preview: { port: 0, host: '127.0.0.1' } })
  cleanups.unshift(() => server.close())
  return `http://127.0.0.1:${server.httpServer.address().port}/`
}

async function openBrowser() {
  const path = BROWSERS.find((candidate) => candidate && existsSync(candidate))
  if (!path) throw new Error('Chrome was not found. Set CHROME_PATH to its program file.')
  const profile = join(folder, 'profile')
  const browser = spawn(path, [
    '--headless=new',
    '--remote-debugging-port=0',
    `--user-data-dir=${profile}`,
    'about:blank',
  ])
  const closed = new Promise((resolve) => browser.once('exit', resolve))
  cleanups.unshift(() => (browser.kill(), closed))

  const portFile = join(profile, 'DevToolsActivePort')
  for (let tries = 0; !existsSync(portFile); tries += 1) {
    if (tries > 100) throw new Error('Chrome did not start.')
    await sleep(100)
  }
  const [port] = readFileSync(portFile, 'utf8').split('\n')
  const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json()
  const socket = new WebSocket(
    targets.find((target) => target.type === 'page').webSocketDebuggerUrl,
  )
  await new Promise((resolve, reject) =>
    Object.assign(socket, { onopen: resolve, onerror: reject }),
  )

  const waiting = new Map()
  socket.onmessage = ({ data }) => {
    const { id, result, error } = JSON.parse(data)
    if (!id) return
    if (error) waiting.get(id).reject(new Error(error.message))
    else waiting.get(id).resolve(result)
    waiting.delete(id)
  }
  let lastId = 0
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      waiting.set(++lastId, { resolve, reject })
      socket.send(JSON.stringify({ id: lastId, method, params }))
    })
  /** Call a function in the page. */
  const call = async (fn, ...args) => {
    const expression = `(${fn})(${args.map((arg) => JSON.stringify(arg)).join()})`
    const { result, exceptionDetails } = await send('Runtime.evaluate', {
      expression,
      returnByValue: true,
    })
    if (exceptionDetails)
      throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text)
    return result.value
  }
  return { send, call }
}

function press(label) {
  const target = [...document.querySelectorAll('button, input')].find(
    (item) => item.getAttribute('aria-label') === label || item.textContent.trim() === label,
  )
  if (!target) throw new Error(`The audit found no button "${label}"`)
  target.click()
}

async function audit({ send, call }, url, screens) {
  const found = new Map()
  const collect = (findings, where) => {
    for (const { level, rule, kind, name, detail } of findings) {
      const key = [level, rule, kind, detail].join('\n')
      if (!found.has(key))
        found.set(key, { level, rule, kind, detail, names: new Set(), places: new Set() })
      found.get(key).names.add(name)
      found.get(key).places.add(where)
    }
  }
  // Without this, a page in a hidden window never shows its keyboard focus.
  await send('Emulation.setFocusEmulationEnabled', { enabled: true })
  await send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
  })
  for (const { name, width, height, control, text } of DEVICES) {
    await send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: 1,
      mobile: name === 'phone',
    })
    for (const theme of ['light', 'dark']) {
      for (const [screen, steps] of Object.entries(screens)) {
        await send('Page.navigate', { url })
        await sleep(500)
        await call(
          (dark) => (localStorage.clear(), localStorage.setItem('darkMode', dark)),
          String(theme === 'dark'),
        )
        await send('Page.reload')
        await sleep(900)
        for (const step of steps) {
          await call(press, step)
          await sleep(400)
        }
        collect(await call(inspect, { width, control, text }), `${name} ${theme} ${screen}`)
        if (theme === 'dark') continue
        // Apple asks for text that can grow by 200 percent.
        await call(() => (document.documentElement.style.fontSize = '200%'))
        await sleep(300)
        collect(
          await call(inspect, { width, control, text, layoutOnly: true }),
          `${name} ${screen}, text at 200%`,
        )
      }
    }
  }
  return [...found.values()]
}

function list(items, show = (item) => item) {
  const [first, ...others] = [...items].filter(Boolean)
  if (!first) return ''
  return `${show(first)}${others.length ? ` and ${others.length} more` : ''}`
}

function print(findings) {
  for (const level of ['error', 'warning']) {
    for (const rule of Object.keys(PAGES)) {
      const group = findings.filter((finding) => finding.level === level && finding.rule === rule)
      if (!group.length) continue
      console.log(
        `\n${level.toUpperCase()} · ${rule} (${group.length})  ${GUIDELINES}/${PAGES[rule]}`,
      )
      for (const { kind, detail, names, places } of group)
        console.log(`  ${kind}${list(names, (name) => ` "${name}"`)}: ${detail}  [${list(places)}]`)
    }
  }
  const errors = findings.filter(({ level }) => level === 'error').length
  console.log(`\n${errors} errors, ${findings.length - errors} warnings.`)
  console.log(
    'Not measurable, so check by hand: meaning carried by color alone, wording, order and grouping.',
  )
  return errors
}

try {
  const [url] = process.argv.slice(2)
  const target = url ?? (await serveApp())
  const findings = await audit(await openBrowser(), target, url ? { page: [] } : SCREENS)
  process.exitCode = print(findings) ? 1 : 0
} finally {
  for (const cleanup of cleanups) await cleanup()
}
