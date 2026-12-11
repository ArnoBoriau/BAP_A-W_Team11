// What the Agora app does once it has Node.js (app/Agora on a Mac and
// windows/launch.ps1 on Windows download that): check everything, get the game
// ready and start it, while a page in the browser shows each step (page.html,
// on http://localhost:4170). The same on both; where they differ, WIN says so.
//
//   node starter.mjs <Resources> <Application Support/Agora>     on a Mac
//   node starter.mjs <Resources> %LOCALAPPDATA%\Agora             on Windows
//
//   1  this computer   macOS or Windows, chip, free disk space
//   2  Google Chrome   the browser the installation is made for
//   3  Node.js         the version this runs on
//   4  internet        only needed when something must be downloaded
//   5  files           the game, unpacked from the app (again when the app is newer)
//   6  Supabase        the keys, and whether the database answers
//   7  modules         npm ci, when they're missing or the app changed them
//   8  build           npm run build, when the game changed
//   9  ports           4173 and 4174 free (an old Agora still running is stopped)
//      firewall        Windows only: lets the second computer in (once, one admin prompt)
//  10  start           scripts/serve.mjs: http://localhost:4173, https on the Wi-Fi
//  11  network         the link for the second computer
//
// Everything lands in that one folder: node, app (the game and its
// modules), houses (saved houses waiting to be sent: they survive updates),
// logs/agora.log. Nothing outside it is touched.

import http from 'node:http'
import net from 'node:net'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawn, execFile, execFileSync } from 'node:child_process'

const WIN = process.platform === 'win32'
const [RES, SUPPORT] = process.argv.slice(2)
const APP = path.join(SUPPORT, 'app')
const HOUSES = path.join(SUPPORT, 'houses')
const STATE = path.join(SUPPORT, 'state.json')
const PIDFILE = path.join(SUPPORT, 'serve.pid')
const LOG = path.join(SUPPORT, 'logs', 'agora.log')
const PAGE = fs.readFileSync(path.join(RES, 'starter', 'page.html'), 'utf8')
const PAYLOAD = JSON.parse(fs.readFileSync(path.join(RES, 'payload.json'), 'utf8')) // { version, lock }

const STATUS_PORT = 4170
const LOCAL_PORT = 4173
const LAN_PORT = LOCAL_PORT + 1
const MIN_FREE_GB = 3

// Node.js for Windows keeps npm next to node.exe; on a Mac it's in lib/.
const BIN = path.dirname(process.execPath)
const NPM = WIN ? path.join(BIN, 'node_modules', 'npm', 'bin', 'npm-cli.js') : path.join(BIN, '..', 'lib', 'node_modules', 'npm', 'bin', 'npm-cli.js')
// Our own node first, so npm's scripts (`node scripts/…`) use it too. Windows
// spells it Path, and keeps what it needs (cmd.exe) on it.
const PATH_KEY = Object.keys(process.env).find((k) => k.toUpperCase() === 'PATH') ?? 'PATH'
const ENV = {
  ...process.env,
  [PATH_KEY]: WIN ? `${BIN};${process.env[PATH_KEY] ?? ''}` : `${BIN}:/usr/bin:/bin:/usr/sbin:/sbin`,
  npm_config_update_notifier: 'false',
  npm_config_fund: 'false',
}
const CHROME = (
  WIN
    ? [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA].map((dir) => dir && path.join(dir, 'Google', 'Chrome', 'Application', 'chrome.exe'))
    : ['/Applications/Google Chrome.app', path.join(os.homedir(), 'Applications/Google Chrome.app')]
).find((p) => p && fs.existsSync(p))
// Windows has had tar since Windows 10; this one, not another on the Path.
const TAR = WIN ? path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe') : 'tar'

fs.mkdirSync(path.dirname(LOG), { recursive: true })
const logFile = fs.createWriteStream(LOG, { flags: 'a' })
const log = (line) => logFile.write(`${new Date().toISOString()} ${line}\n`)
log(`--- starting Agora ${PAYLOAD.version}, node ${process.version}`)

// --- what the page shows ---------------------------------------------------

const STEPS = [
  ['system', WIN ? 'This PC' : 'This Mac'],
  ['chrome', 'Google Chrome'],
  ['node', 'Node.js'],
  ['internet', 'Internet'],
  ['files', 'Agora files'],
  ['keys', 'Database'],
  ['modules', 'Modules'],
  ['build', 'Build'],
  ['ports', 'Ports'],
  ...(WIN ? [['firewall', 'Firewall']] : []),
  ['start', 'Start'],
  ['network', 'Second computer'],
]
const status = {
  phase: 'working', // working | ready | failed | stopped
  version: PAYLOAD.version,
  steps: STEPS.map(([id, title]) => ({ id, title, state: 'waiting', detail: '' })),
  ready: null, // { local, lan: [...] }
  log: LOG,
}
const listeners = new Set()
const publish = () => {
  const data = `data: ${JSON.stringify(status)}\n\n`
  for (const res of listeners) res.write(data)
}
const step = (id, state, detail = '') => {
  Object.assign(status.steps.find((s) => s.id === id), { state, detail })
  log(`[${id}] ${state}${detail ? `: ${detail}` : ''}`)
  publish()
}
// A step that stops everything: the page explains, with Try again.
class Stop extends Error {}
const stop = (id, detail) => {
  step(id, 'fail', detail)
  throw new Stop(detail)
}

// --- the steps ---------------------------------------------------------------

const readState = () => {
  try {
    return JSON.parse(fs.readFileSync(STATE, 'utf8'))
  } catch {
    return {}
  }
}
const writeState = (patch) => fs.writeFileSync(STATE, JSON.stringify({ ...readState(), ...patch }, null, 2))

async function checkSystem() {
  step('system', 'busy')
  let line
  if (WIN) {
    const build = Number(os.release().split('.')[2]) // 10.0.22631: 22000 and up is Windows 11
    line = `Windows ${build >= 22000 ? 11 : 10}, ${os.arch() === 'arm64' ? 'ARM' : '64-bit'}`
  } else {
    const version = execFileSync('sw_vers', ['-productVersion']).toString().trim()
    line = `macOS ${version}, ${os.cpus()[0]?.model?.includes('Apple') ? 'Apple silicon' : 'Intel'}`
  }
  let free = Infinity
  try {
    const { bavail, bsize } = fs.statfsSync(SUPPORT)
    free = (bavail * bsize) / 1e9
    line += `, ${free.toFixed(0)} GB free`
  } catch {
    // no number for the free space: carry on
  }
  if (free < MIN_FREE_GB) step('system', 'warn', `${line}. Agora needs about ${MIN_FREE_GB} GB: free up some space if the install fails.`)
  else step('system', 'ok', line)
}

async function checkChrome() {
  if (CHROME) step('chrome', 'ok', 'Installed')
  else step('chrome', 'warn', 'Not found. Agora is made for Chrome: install it from google.com/chrome. Other browsers may not allow the camera.')
}

async function checkNode() {
  step('node', 'ok', process.version)
}

let online = false
async function checkInternet() {
  step('internet', 'busy')
  try {
    const res = await fetch('https://registry.npmjs.org/-/ping', { signal: AbortSignal.timeout(6000) })
    online = res.ok
  } catch {
    online = false
  }
  if (online) step('internet', 'ok', 'Connected')
  else step('internet', 'warn', 'Offline. That’s fine once everything is installed; the first start needs internet.')
}

async function unpack() {
  step('files', 'busy')
  const state = readState()
  if (state.version === PAYLOAD.version && fs.existsSync(path.join(APP, 'package.json'))) {
    linkHouses()
    return step('files', 'ok', `Version ${PAYLOAD.version}`)
  }
  step('files', 'busy', `Unpacking version ${PAYLOAD.version}…`)
  const next = `${APP}.next`
  fs.rmSync(next, { recursive: true, force: true, maxRetries: 10 })
  fs.mkdirSync(next, { recursive: true })
  await run('files', TAR, ['-xzf', path.join(RES, 'agora.tar.gz'), '-C', next], { quiet: true })
  // Same modules as before: keep them, no need to download them again.
  const keep = state.lock === PAYLOAD.lock && fs.existsSync(path.join(APP, 'node_modules'))
  if (keep) await move(path.join(APP, 'node_modules'), path.join(next, 'node_modules'))
  unlinkHouses() // the link only, before the old folder goes: never the houses themselves
  fs.rmSync(APP, { recursive: true, force: true, maxRetries: 10 })
  await move(next, APP)
  linkHouses()
  writeState({ version: PAYLOAD.version, lock: keep ? state.lock : null, built: null })
  step('files', 'ok', `Version ${PAYLOAD.version}${state.version ? ` (was ${state.version})` : ''}`)
}

// Saved houses live outside the game's folder, so an update never loses one
// that's still waiting to be sent (house-store.js writes to app/houses). On
// Windows the link is a junction: that needs no administrator.
function linkHouses() {
  fs.mkdirSync(HOUSES, { recursive: true })
  const link = path.join(APP, 'houses')
  const now = lstat(link)
  if (now?.isSymbolicLink()) return
  if (now) {
    for (const f of fs.readdirSync(link)) fs.renameSync(path.join(link, f), path.join(HOUSES, f))
    fs.rmSync(link, { recursive: true })
  }
  fs.symlinkSync(HOUSES, link, 'junction')
}
function unlinkHouses() {
  const link = path.join(APP, 'houses')
  if (lstat(link)?.isSymbolicLink()) fs.unlinkSync(link)
}
function lstat(file) {
  try {
    return fs.lstatSync(file)
  } catch {
    return null
  }
}

async function checkKeys() {
  step('keys', 'busy')
  const env = readEnv(path.join(APP, '.env.local'))
  const url = env.SUPABASE_URL
  const key = env.SUPABASE_SECRET_KEY
  if (!url || !key) return step('keys', 'warn', 'No database keys in this app. The game runs with its built-in materials, and houses aren’t saved to the archive.')
  try {
    const res = await fetch(`${url}/rest/v1/materials?select=id&limit=1`, { headers: { apikey: key }, signal: AbortSignal.timeout(6000) })
    if (res.ok) step('keys', 'ok', 'Connected: materials load and houses go to the archive')
    else step('keys', 'warn', `The database said ${res.status}. The game uses its built-in materials; houses are kept here and sent later.`)
  } catch {
    step('keys', 'warn', 'The database doesn’t answer (offline?). The game uses its built-in materials; houses are kept here and sent when it’s back.')
  }
}

function readEnv(file) {
  try {
    return Object.fromEntries(
      fs
        .readFileSync(file, 'utf8')
        .split('\n')
        .map((line) => line.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/))
        .filter(Boolean)
        .map(([, k, v]) => [k, v.replace(/^['"]|['"]$/g, '')]),
    )
  } catch {
    return {}
  }
}

async function installModules() {
  step('modules', 'busy')
  const state = readState()
  const present = ['vite', '@vitejs/plugin-react', '@supabase/supabase-js', 'ws', 'three'].every((m) => fs.existsSync(path.join(APP, 'node_modules', m, 'package.json')))
  if (present && state.lock === PAYLOAD.lock) return step('modules', 'ok', 'Installed')
  if (!online) stop('modules', 'The modules need to be downloaded, and this computer is offline. Connect to the internet and choose Try again.')
  const started = Date.now()
  const tick = setInterval(() => step('modules', 'busy', `Downloading and installing… ${Math.round((Date.now() - started) / 1000)} s (the first time takes a few minutes)`), 1000)
  try {
    await run('modules', process.execPath, [NPM, 'ci', '--no-audit', '--no-fund', '--loglevel=error'], { cwd: APP })
  } finally {
    clearInterval(tick)
  }
  writeState({ lock: PAYLOAD.lock, built: null })
  step('modules', 'ok', `Installed in ${Math.round((Date.now() - started) / 1000)} s`)
}

async function build() {
  step('build', 'busy')
  if (readState().built === PAYLOAD.version && fs.existsSync(path.join(APP, 'dist', 'index.html'))) return step('build', 'ok', 'Up to date')
  step('build', 'busy', 'Building the game…')
  await run('build', process.execPath, [NPM, 'run', 'build'], { cwd: APP })
  writeState({ built: PAYLOAD.version })
  step('build', 'ok', 'Built')
}

async function freePorts() {
  step('ports', 'busy')
  // An Agora from before that's still running (after a crash, say): stop it.
  // The one we wrote down, and any of ours holding the ports.
  const noted = Number(fs.existsSync(PIDFILE) && fs.readFileSync(PIDFILE, 'utf8'))
  const ours = [noted, ...[LOCAL_PORT, LAN_PORT].flatMap(holders)].filter((pid, i, all) => pid && all.indexOf(pid) === i && alive(pid) && isOurServer(pid))
  for (const pid of ours) await end(pid)
  fs.rmSync(PIDFILE, { force: true })
  for (const port of [LOCAL_PORT, LAN_PORT]) {
    if (!(await portFree(port))) stop('ports', `Port ${port} is in use by another program. Quit it (or restart the computer) and choose Try again.`)
  }
  if (ours.length) return step('ports', 'ok', `Stopped an Agora that was still running; ${LOCAL_PORT} and ${LAN_PORT} free`)
  step('ports', 'ok', `${LOCAL_PORT} and ${LAN_PORT} free`)
}

// Windows only: lets the second computer in. Windows Firewall keeps node.exe
// off the Wi-Fi until someone allows it, and its own prompt goes wrong too
// easily: it opens behind Chrome, only ticks Private networks (a venue's Wi-Fi
// is often Public), and cancelling it adds a rule that blocks node.exe. So
// Agora adds its own rule, once, with one Windows admin prompt: it removes the
// block rules for its node.exe and lets it in on the https port, on every
// network. With that rule there, Windows' own prompt doesn't come back.
const FIREWALL_RULE = 'Agora-node'
async function openFirewall() {
  if (!WIN) return
  step('firewall', 'busy')
  const program = process.execPath
  const ours = await powershell(
    `$r = Get-NetFirewallRule -Name '${FIREWALL_RULE}' -ErrorAction SilentlyContinue; ` +
      `if ($r -and $r.Enabled -eq 'True' -and $r.Action -eq 'Allow') { ($r | Get-NetFirewallApplicationFilter).Program }`,
  ).catch(() => '')
  if (ours.toLowerCase() === program.toLowerCase()) return step('firewall', 'ok', 'The second computer may connect')

  step('firewall', 'busy', 'Windows asks whether Windows PowerShell may make changes: choose Yes.')
  const admin = [
    "$ErrorActionPreference = 'Stop'",
    `$p = '${program.replaceAll("'", "''")}'`,
    // Rules Windows made for this node.exe when its prompt was cancelled: a block wins over any allow.
    'Get-NetFirewallApplicationFilter | Where-Object { [Environment]::ExpandEnvironmentVariables($_.Program) -ieq $p } |' +
      " Get-NetFirewallRule | Where-Object { $_.Direction -eq 'Inbound' -and $_.Action -eq 'Block' } | Remove-NetFirewallRule",
    `Remove-NetFirewallRule -Name '${FIREWALL_RULE}' -ErrorAction SilentlyContinue`,
    `New-NetFirewallRule -Name '${FIREWALL_RULE}' -DisplayName 'Agora' -Description 'Lets the second computer open Agora' ` +
      `-Direction Inbound -Action Allow -Program $p -Protocol TCP -LocalPort ${LAN_PORT} -Profile Any | Out-Null`,
  ].join('\n')
  const result = await powershell(
    `try { (Start-Process powershell.exe -Verb RunAs -Wait -PassThru -WindowStyle Hidden ` +
      `-ArgumentList '-NoProfile','-EncodedCommand','${encodePowershell(admin)}').ExitCode } catch { 'cancelled' }`,
  ).catch((error) => error.message)
  if (result === '0') return step('firewall', 'ok', 'The second computer may connect')
  log(`[firewall] ${result}`)
  step(
    'firewall',
    'warn',
    result === 'cancelled'
      ? "Not allowed: the second computer can't connect. Choose Try again, then Yes."
      : "Couldn't change the firewall: the second computer may not connect. The log has the details.",
  )
}

let server = null
async function start() {
  step('start', 'busy', 'Starting…')
  const child = spawn(process.execPath, ['scripts/serve.mjs'], { cwd: APP, env: { ...ENV, AGORA_PORT: String(LOCAL_PORT) }, windowsHide: true })
  server = child
  fs.writeFileSync(PIDFILE, String(child.pid))
  const ready = await new Promise((resolve, reject) => {
    let out = ''
    child.stdout.on('data', (chunk) => {
      out += chunk
      let nl
      while ((nl = out.indexOf('\n')) >= 0) {
        const line = out.slice(0, nl).trim()
        out = out.slice(nl + 1)
        if (!line) continue
        log(`[server] ${line}`)
        try {
          const message = JSON.parse(line)
          if (message.ready) resolve(message.ready)
        } catch {
          // an ordinary log line
        }
      }
    })
    child.stderr.on('data', (chunk) => log(`[server] ${String(chunk).trimEnd()}`))
    child.once('exit', (code) => reject(new Error(`The game stopped right away (code ${code}). The log has the details.`)))
    setTimeout(() => reject(new Error('The game took too long to start. The log has the details.')), 30000)
  }).catch((error) => stop('start', error.message))

  // Stopping later on its own: say so, with Try again.
  child.once('exit', (code) => {
    if (status.phase === 'stopped' || server !== child) return
    status.phase = 'failed'
    step('start', 'fail', `The game stopped (code ${code}). Choose Try again; the log has the details.`)
  })
  status.ready = ready
  step('start', 'ok', `Running on ${ready.local}`)
  if (ready.lan.length) step('network', 'ok', ready.lan.join(', '))
  else step('network', 'warn', 'Not on a network. This computer works on its own; for a second computer, connect both to the same Wi-Fi and choose Try again.')
}

// --- doing it ----------------------------------------------------------------

let running = null
let opened = false
async function getReady() {
  stopServer() // Try again: the game starts afresh (its old exit isn't a failure)
  status.phase = 'working'
  status.ready = null
  for (const s of status.steps) Object.assign(s, { state: 'waiting', detail: '' })
  publish()
  try {
    for (const fn of [checkSystem, checkChrome, checkNode, checkInternet, unpack, checkKeys, installModules, build, freePorts, openFirewall, start]) await fn()
    status.phase = 'ready'
    publish()
    if (!opened) {
      opened = true
      openInBrowser(status.ready.local)
    }
  } catch (error) {
    if (!(error instanceof Stop)) {
      const current = status.steps.find((s) => s.state === 'busy')
      step(current?.id ?? 'start', 'fail', error.message)
    }
    status.phase = 'failed'
    publish()
  }
}
const again = () => (running ??= getReady().finally(() => (running = null)))

async function repair() {
  stopServer()
  step('modules', 'busy', 'Removing the modules and the build…')
  fs.rmSync(path.join(APP, 'node_modules'), { recursive: true, force: true, maxRetries: 10 })
  fs.rmSync(path.join(APP, 'dist'), { recursive: true, force: true })
  writeState({ lock: null, built: null })
  again()
}

function stopServer() {
  const child = server
  server = null
  child?.kill('SIGTERM')
  fs.rmSync(PIDFILE, { force: true })
}

function quit() {
  status.phase = 'stopped'
  publish()
  stopServer()
  log('--- stopped')
  setTimeout(() => process.exit(0), 300)
}

// --- the status page ---------------------------------------------------------

const page = http.createServer((req, res) => {
  const { pathname } = new URL(req.url, 'http://x')
  if (req.method === 'GET' && pathname === '/') return res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(PAGE)
  if (req.method === 'GET' && pathname === '/status') return res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(status))
  if (req.method === 'GET' && pathname === '/events') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' })
    res.write(`data: ${JSON.stringify(status)}\n\n`)
    listeners.add(res)
    return req.on('close', () => listeners.delete(res))
  }
  // Only from this page: a POST with our own header, which another site can't send.
  if (req.method === 'POST' && req.headers['x-agora'] === '1') {
    const action = { '/again': again, '/repair': repair, '/stop': quit, '/open': () => openInBrowser(status.ready?.local), '/log': showLog }[pathname]
    if (action) {
      action()
      return res.writeHead(204).end()
    }
  }
  res.writeHead(404).end()
})
page.listen(STATUS_PORT, '127.0.0.1', () => {
  openInBrowser(`http://localhost:${STATUS_PORT}`)
  again()
})
page.on('error', (error) => {
  // Already running (the app was opened twice at once): show that one.
  log(`status page: ${error.message}`)
  openInBrowser(`http://localhost:${STATUS_PORT}`)
  process.exit(0)
})
process.on('SIGTERM', quit)
process.on('SIGINT', quit)
process.on('uncaughtException', (error) => log(`unexpected: ${error.stack}`)) // logged, and Agora carries on

// --- little helpers ------------------------------------------------------------

function openInBrowser(url) {
  if (!url || process.env.AGORA_NO_BROWSER) return // testing without windows popping up
  if (!WIN) return spawn('open', CHROME ? ['-a', CHROME, url] : [url], { stdio: 'ignore' })
  // Without Chrome, explorer opens a link in the default browser.
  spawn(CHROME ?? 'explorer.exe', [url], { stdio: 'ignore', detached: true }).unref()
}

// The log, selected in Finder or in Explorer.
function showLog() {
  if (WIN) spawn('explorer.exe', [`/select,"${LOG}"`], { stdio: 'ignore', detached: true, windowsVerbatimArguments: true }).unref()
  else spawn('open', ['-R', LOG], { stdio: 'ignore' })
}

// A command, its output in the log; the last line shows on the page while it runs.
function run(id, cmd, args, { cwd = SUPPORT, quiet = false } = {}) {
  log(`$ ${path.basename(cmd)} ${args.map((a) => path.basename(a)).join(' ')}`)
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { cwd, env: ENV, windowsHide: true })
    const tail = []
    const take = (chunk) => {
      for (const line of String(chunk).split('\n').map((l) => l.trim()).filter(Boolean)) {
        log(`  ${line}`)
        tail.push(line)
        if (tail.length > 6) tail.shift()
        if (!quiet && id === 'build') step(id, 'busy', line.slice(0, 120))
      }
    }
    child.stdout.on('data', take)
    child.stderr.on('data', take)
    child.on('error', reject)
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${tail.at(-1) ?? `Stopped with code ${code}`}. Choose Repair, or look in the log.`))))
  })
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// Renaming a folder just unpacked: on Windows the virus scanner may still be
// reading it, which says "in use" for a moment. Try for a few seconds.
async function move(from, to) {
  for (let i = 0; ; i++) {
    try {
      return fs.renameSync(from, to)
    } catch (error) {
      if (i >= 25 || !['EPERM', 'EBUSY', 'EACCES'].includes(error.code)) throw error
      await sleep(200)
    }
  }
}

// Politely, then not. (Windows has no politely: it ends at once.)
async function end(pid) {
  process.kill(pid, 'SIGTERM')
  for (let i = 0; i < 30 && alive(pid); i++) await sleep(100)
  if (alive(pid)) process.kill(pid, 'SIGKILL')
  for (let i = 0; i < 20 && alive(pid); i++) await sleep(100)
}

// Who listens on a port (lsof, or netstat on Windows), and whether that's our
// game server.
function holders(port) {
  try {
    if (!WIN) return execFileSync('lsof', ['-nP', `-iTCP:${port}`, '-sTCP:LISTEN', '-t']).toString().split('\n').map(Number).filter(Boolean)
    // "TCP  0.0.0.0:4174  0.0.0.0:0  LISTENING  1234". The state is in the
    // computer's language, so: listening is the one with no other side (…:0).
    return execFileSync('netstat', ['-ano', '-p', 'TCP'], { windowsHide: true })
      .toString()
      .split('\n')
      .map((line) => line.trim().split(/\s+/))
      .filter(([proto, here, there]) => proto === 'TCP' && here?.endsWith(`:${port}`) && /:0$/.test(there ?? ''))
      .map((cols) => Number(cols.at(-1)))
      .filter(Boolean)
  } catch {
    return [] // nobody
  }
}
function isOurServer(pid) {
  try {
    const command = WIN
      ? execFileSync('powershell.exe', ['-NoProfile', '-Command', `(Get-CimInstance Win32_Process -Filter "ProcessId=${pid}").CommandLine`], { windowsHide: true })
      : execFileSync('ps', ['-o', 'command=', '-p', String(pid)])
    return command.toString().includes('scripts/serve.mjs')
  } catch {
    return false
  }
}

function alive(pid) {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

// A PowerShell script, encoded so nothing in it needs quoting. Its output, trimmed.
const encodePowershell = (script) => Buffer.from(script, 'utf16le').toString('base64')
function powershell(script) {
  return new Promise((resolve, reject) =>
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encodePowershell(script)], { windowsHide: true }, (error, stdout, stderr) =>
      error ? reject(new Error(String(stderr).trim() || error.message)) : resolve(String(stdout).trim()),
    ),
  )
}

function portFree(port) {
  return new Promise((resolve) => {
    const probe = net.createServer()
    probe.once('error', () => resolve(false))
    probe.listen(port, () => probe.close(() => resolve(true)))
  })
}
