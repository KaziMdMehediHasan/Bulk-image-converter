// Startup benchmark: launches the built app N times and reports, per run and as a median,
//   page   - ms from process spawn until the renderer's navigation starts (main-process startup)
//   fcp    - ms from process spawn until first contentful paint
//   ready  - ms from process spawn until the UI is interactive (settings loaded, nav rendered)
// Run `npm run build` first, close any running Facet, then: node tools/startup-bench.mjs [runs]
import { spawn, execSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const exe = path.join(root, 'node_modules/electron/dist', process.platform === 'win32' ? 'electron.exe' : 'electron')
const runs = Number(process.argv[2] ?? 7)
const PORT = 9333
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function once() {
  const t0 = Date.now()
  const child = spawn(exe, ['.', `--remote-debugging-port=${PORT}`], { cwd: root, stdio: 'ignore' })
  let page
  for (let i = 0; i < 400 && !page; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()
      page = list.find((t) => t.type === 'page' && !t.url.startsWith('devtools'))
    } catch {
      /* not listening yet */
    }
    if (!page) await sleep(25)
  }
  const ws = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise((r) => (ws.onopen = r))
  let id = 0
  const pending = new Map()
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data)
    if (m.id && pending.has(m.id)) {
      pending.get(m.id)(m)
      pending.delete(m.id)
    }
  }
  const ev = (expression) =>
    new Promise((res) => {
      const i = ++id
      pending.set(i, (m) => res(m.result?.result?.value))
      ws.send(JSON.stringify({ id: i, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }))
    })
  // Poll (the first evaluations can land in the pre-navigation document, which is then destroyed),
  // stamping the moment the interactive UI appears.
  let r
  for (let i = 0; i < 1200 && !r; i++) {
    const v = await Promise.race([
      ev(`(()=>{if(!document.querySelector('.nav__item'))return null;window.__readyAt??=performance.now();const fcp=performance.getEntriesByType('paint').find(p=>p.name==='first-contentful-paint');return fcp?JSON.stringify({origin:performance.timeOrigin,fcp:fcp.startTime,ready:window.__readyAt}):null})()`),
      sleep(300)
    ])
    if (v) r = JSON.parse(v)
    else await sleep(5)
  }
  ws.close()
  if (process.platform === 'win32') execSync(`taskkill /PID ${child.pid} /T /F`, { stdio: 'ignore' })
  else child.kill()
  await sleep(700)
  return { page: r.origin - t0, fcp: r.origin + r.fcp - t0, ready: r.origin + r.ready - t0 }
}

const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)]
const out = []
for (let i = 0; i < runs; i++) {
  const r = await once()
  out.push(r)
  console.log(`run ${i + 1}: page ${r.page.toFixed(0)}  fcp ${r.fcp.toFixed(0)}  ready ${r.ready.toFixed(0)}`)
}
const warm = out.slice(1) // the first run warms the disk cache
console.log(`median (warm): page ${med(warm.map((r) => r.page)).toFixed(0)}  fcp ${med(warm.map((r) => r.fcp)).toFixed(0)}  ready ${med(warm.map((r) => r.ready)).toFixed(0)} ms`)
