import { writeFileSync } from 'node:fs'

const PORT = process.env.CDP_PORT ?? '9333'
async function endpoint() {
  const res = await fetch('http://127.0.0.1:' + PORT + '/json/version')
  return (await res.json()).webSocketDebuggerUrl
}
let nextId = 1
const pending = new Map()
const events = []
let ws
function send(method, params = {}, sessionId) {
  const id = nextId++
  ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }))
  return new Promise((resolve, reject) => pending.set(id, { resolve, reject }))
}
async function connect() {
  ws = new WebSocket(await endpoint())
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject })
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data)
    if (msg.id && pending.has(msg.id)) {
      const p = pending.get(msg.id); pending.delete(msg.id)
      if (msg.error) p.reject(new Error(msg.error.message)); else p.resolve(msg.result)
    } else if (msg.method) events.push(msg)
  }
}
async function newTarget(url) {
  const res = await fetch('http://127.0.0.1:' + PORT + '/json/new?' + encodeURIComponent(url), { method: 'PUT' })
  return await res.json()
}
const sleep = (ms) => new Promise(r => setTimeout(r, ms))
function textOf(args) { return JSON.stringify(args) }

async function main() {
  const [url, stepsFile] = process.argv.slice(2)
  const steps = JSON.parse(await (await import('node:fs/promises')).readFile(stepsFile, 'utf8'))
  await connect()
  const target = await newTarget('about:blank')
  const attached = await send('Target.attachToTarget', { targetId: target.id, flatten: true })
  const sid = attached.sessionId
  const call = (m, p) => send(m, p, sid)
  await call('Page.enable'); await call('Runtime.enable'); await call('Log.enable')
  await call('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
  const results = []
  for (const step of steps) {
    if (step.goto) { await call('Page.navigate', { url: step.goto }); await sleep(step.wait ?? 4000) }
    else if (step.wait) await sleep(step.wait)
    else if (step.eval) {
      const r = await call('Runtime.evaluate', { expression: step.eval, awaitPromise: true, returnByValue: true })
      results.push({ label: step.label ?? 'eval', value: r.result?.value ?? r.result?.description ?? null, exception: r.exceptionDetails?.text })
    } else if (step.shot) {
      const r = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
      writeFileSync(step.shot, Buffer.from(r.data, 'base64'))
      results.push({ label: 'shot', path: step.shot })
    } else if (step.mouse) {
      await call('Input.dispatchMouseEvent', { type: 'mousePressed', x: step.mouse.x, y: step.mouse.y, button: 'left', clickCount: 1 })
      await call('Input.dispatchMouseEvent', { type: 'mouseReleased', x: step.mouse.x, y: step.mouse.y, button: 'left', clickCount: 1 })
      await sleep(step.wait ?? 800)
    } else if (step.key) {
      await call('Input.dispatchKeyEvent', { type: 'keyDown', key: step.key, code: step.key, windowsVirtualKeyCode: step.key === 'Escape' ? 27 : 0 })
      await call('Input.dispatchKeyEvent', { type: 'keyUp', key: step.key, code: step.key, windowsVirtualKeyCode: step.key === 'Escape' ? 27 : 0 })
      await sleep(step.wait ?? 500)
    } else if (step.viewport) {
      await call('Emulation.setDeviceMetricsOverride', { width: step.viewport.width, height: step.viewport.height, deviceScaleFactor: 1, mobile: false })
      await sleep(500)
    }
  }
  const problems = events.filter(e => ['Runtime.exceptionThrown', 'Log.entryAdded'].includes(e.method) || (e.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(e.params.type)))
    .map(e => e.method === 'Runtime.consoleAPICalled' ? { kind: 'console.' + e.params.type, text: e.params.args.map(a => a.value ?? a.description ?? '').join(' ') } : e.method === 'Log.entryAdded' ? { kind: 'log.' + e.params.entry.level, text: e.params.entry.text, url: e.params.entry.url } : { kind: 'exception', text: e.params.exceptionDetails?.exception?.description ?? e.params.exceptionDetails?.text })
  console.log(JSON.stringify({ results, problems, title: await call('Runtime.evaluate', { expression: 'document.title', returnByValue: true }).then(r => r.result.value) }, null, 1))
  ws.close()
  process.exit(0)
}
main().catch(e => { console.error('CDP-FAIL', e.message); process.exit(1) })
