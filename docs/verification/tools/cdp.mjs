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

async function main() {
  const [url, stepsFile] = process.argv.slice(2)
  const targetUrl = new URL(url)
  const rawSteps = await (await import('node:fs/promises')).readFile(stepsFile, 'utf8')
  // Step scripts are reusable: `http://127.0.0.1:<port>/?token=<token>` is
  // filled from the host URL passed on the command line. Literal URLs still work.
  const substitutions = {
    '<port>': targetUrl.port,
    '<token>': targetUrl.searchParams.get('token') ?? '',
  }
  const resolvedSteps = Object.entries(substitutions).reduce((text, [key, value]) => text.split(key).join(value), rawSteps)
  const steps = JSON.parse(resolvedSteps)
  await connect()
  const target = await newTarget('about:blank')
  const attached = await send('Target.attachToTarget', { targetId: target.id, flatten: true })
  const sid = attached.sessionId
  const call = (m, p) => send(m, p, sid)
  await call('Page.enable'); await call('Runtime.enable'); await call('Log.enable')
  await call('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
  const results = []
  for (const step of steps) {
    // Installed before any navigation, so page-level errors are captured too.
    if (step.type) {
      await call('Input.insertText', { text: step.type })
      await sleep(step.wait ?? 300)
    } else if (step.press) {
      const codes = { Enter: 13, Escape: 27 }
      const vk = codes[step.press] ?? 0
      await call('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: step.press, code: step.press, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk })
      await call('Input.dispatchKeyEvent', { type: 'char', key: step.press === 'Enter' ? '\r' : step.press, text: step.press === 'Enter' ? '\r' : undefined, windowsVirtualKeyCode: vk })
      await call('Input.dispatchKeyEvent', { type: 'keyUp', key: step.press, code: step.press, windowsVirtualKeyCode: vk })
      await sleep(step.wait ?? 500)
    } else if (step.hook) await call('Page.addScriptToEvaluateOnNewDocument', { source: step.hook })
    else if (step.locale) {
      // The client follows the browser language; override it before any navigation.
      await call('Network.enable')
      await call('Network.setExtraHTTPHeaders', { headers: { 'Accept-Language': step.locale } })
      try { await call('Emulation.setLocaleOverride', { locale: step.locale }) } catch {}
    }
    else if (step.goto) { await call('Page.navigate', { url: step.goto }); await sleep(step.wait ?? 4000) }
    else if (step.wait) await sleep(step.wait)
    else if (step.eval) {
      const r = await call('Runtime.evaluate', { expression: step.eval, awaitPromise: true, returnByValue: true })
      results.push({ label: step.label ?? 'eval', value: r.result?.value ?? r.result?.description ?? null, exception: r.exceptionDetails?.text })
    } else if (step.scroll) {
      await call('Runtime.evaluate', {
        expression: '(()=>{const e=document.querySelector(' + JSON.stringify(step.scroll.selector) + ');if(!e)return "missing";e.scrollIntoView({block:' + JSON.stringify(step.scroll.block ?? 'center') + '});return "ok"})()',
        returnByValue: true,
      })
      await sleep(step.wait ?? 500)
    } else if (step.shot) {
      const r = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
      writeFileSync(step.shot, Buffer.from(r.data, 'base64'))
      results.push({ label: 'shot', path: step.shot })
    } else if (step.shotExpr) {
      // Crop an element chosen by an arbitrary expression (scrolls it into view first).
      const box = await call('Runtime.evaluate', {
        expression: '(function(){const __el=(' + step.shotExpr + ');if(!__el)return null;__el.scrollIntoView({block:"center"});const r=__el.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height}})()',
        returnByValue: true,
      })
      const b = box.result?.value
      if (!b || !b.width) { results.push({ label: 'shotExpr', file: step.file, error: 'expr missing' }); continue }
      await sleep(400)
      const r = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false, clip: { x: b.x, y: b.y, width: b.width, height: b.height, scale: step.scale ?? 2 } })
      writeFileSync(step.file, Buffer.from(r.data, 'base64'))
      results.push({ label: 'shotExpr', file: step.file, box: b })
    } else if (step.shotExprUnion) {
      // Crop the bounding box of several expressions (for example the Options
      // block together with the Profile gate block) after centring the first.
      const exprs = JSON.stringify(step.shotExprUnion)
      const box = await call('Runtime.evaluate', {
        expression: '(function(){const es=' + exprs + '.map(function(e){return eval(e)}).filter(Boolean);if(!es.length)return null;es[0].scrollIntoView({block:"center"});const rs=es.map(function(e){return e.getBoundingClientRect()});const pad=' + Number(step.pad ?? 0) + ';const x=Math.min.apply(null,rs.map(function(r){return r.left}))-pad;const y=Math.min.apply(null,rs.map(function(r){return r.top}))-pad;const right=Math.max.apply(null,rs.map(function(r){return r.right}))+pad;const bottom=Math.max.apply(null,rs.map(function(r){return r.bottom}))+pad;return {x:x,y:y,width:right-x,height:bottom-y}})()',
        returnByValue: true,
      })
      const b = box.result?.value
      if (!b || !b.width) { results.push({ label: 'shotExprUnion', file: step.file, error: 'expressions missing' }); continue }
      await sleep(500)
      const r = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false, clip: { x: b.x, y: b.y, width: b.width, height: b.height, scale: step.scale ?? 2 } })
      writeFileSync(step.file, Buffer.from(r.data, 'base64'))
      results.push({ label: 'shotExprUnion', file: step.file, box: b })
    } else if (step.shotSelector) {
      // Element crop: real pixels from the live page, at step.scale (2 = retina).
      const box = await call('Runtime.evaluate', {
        expression: '(()=>{const e=document.querySelector(' + JSON.stringify(step.shotSelector) + ');if(!e)return null;const r=e.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height}})()',
        returnByValue: true,
      })
      const b = box.result?.value
      if (!b || !b.width) { results.push({ label: 'shot', path: step.file, error: 'selector missing' }); continue }
      const r = await call('Page.captureScreenshot', {
        format: 'png',
        captureBeyondViewport: false,
        clip: { x: b.x, y: b.y, width: b.width, height: b.height, scale: step.scale ?? 2 },
      })
      writeFileSync(step.file, Buffer.from(r.data, 'base64'))
      results.push({ label: 'element-shot', path: step.file, box: b })
    } else if (step.mouse) {
      await call('Input.dispatchMouseEvent', { type: 'mousePressed', x: step.mouse.x, y: step.mouse.y, button: 'left', clickCount: 1 })
      await call('Input.dispatchMouseEvent', { type: 'mouseReleased', x: step.mouse.x, y: step.mouse.y, button: 'left', clickCount: 1 })
      await sleep(step.wait ?? 800)
    } else if (step.key) {
      await call('Input.dispatchKeyEvent', { type: 'keyDown', key: step.key, code: step.key, windowsVirtualKeyCode: step.key === 'Escape' ? 27 : 0 })
      await call('Input.dispatchKeyEvent', { type: 'keyUp', key: step.key, code: step.key, windowsVirtualKeyCode: step.key === 'Escape' ? 27 : 0 })
      await sleep(step.wait ?? 500)
    } else if (step.viewport) {
      await call('Emulation.setDeviceMetricsOverride', { width: step.viewport.width, height: step.viewport.height, deviceScaleFactor: step.viewport.dpr ?? 1, mobile: false })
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