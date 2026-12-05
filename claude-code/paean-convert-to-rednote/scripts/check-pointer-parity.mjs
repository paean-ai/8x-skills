#!/usr/bin/env node
/*
 * check-pointer-parity.mjs — is the work playable with a mouse at phone size?
 *
 *   node check-pointer-parity.mjs <dist-dir> [--start x,y] [--control <selector>] [--settle-ms 4500] [--timeout-ms 90000] [--json]
 *
 * The failure this catches is the one that keeps reaching the market as
 * "Mini-tool functionality defect, possibly because the page button cannot be clicked":
 *
 *   `@media (pointer: coarse)` / `navigator.maxTouchPoints` answer "is this a touch
 *   device". What the work needs to know is "is the phone layout in use". The two
 *   disagree in exactly the setup reviewers use — a desktop browser narrowed to phone
 *   size — where the phone layout applies (no keyboard legend, assumes a virtual stick)
 *   but the pointer is a mouse, so the stick stays display:none. Nothing is operable.
 *
 * Three independent checks, because they fail for different reasons:
 *
 *   1. PARITY    same viewport, mouse vs touch: which control-like elements vanish
 *                under the mouse. That is the gating bug.
 *   2. BINDING   controls that stay visible but registered only touch* listeners.
 *                Visible and dead under a mouse — same symptom, different cause.
 *   3. RESPONSE  actually drag the control with the mouse and require the screen to
 *                change. This is a visual hint only: automatic animation or the knob
 *                itself can change pixels without moving the player.
 *
 * Exit 1 reports findings; exit 2 means unverified/timeout. Screenshot
 * response alone never proves gameplay; complete project-specific state tests.
 */
import path from 'node:path'
import fs from 'node:fs'
import { existsSync } from 'node:fs'

/** Recursively list files under dist (for static scanning). */
function walkFiles(dir) {
  const out = []
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const f = path.join(dir, e.name)
    if (e.isDirectory()) out.push(...walkFiles(f))
    else out.push(f)
  }
  return out
}
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'

/* The skill lives outside the project, so a bare `import 'playwright'` resolves against
   the skill directory and misses the project's (or the global) install. Search upward
   from the artifact first, then from this script, then fall back to the global root —
   same approach the pipeline uses for esbuild. */
/* playwright ships CJS, so a dynamic import hands it back under `default`. */
const pick = (mod) => (mod && mod.chromium) || (mod && mod.default && mod.default.chromium)

async function loadChromium(fromDir) {
  const tried = []
  const roots = []
  for (let d = path.resolve(fromDir); ; d = path.dirname(d)) {
    roots.push(d)
    if (d === path.dirname(d)) break
  }
  roots.push(path.dirname(new URL(import.meta.url).pathname))
  for (const r of roots) {
    const p = path.join(r, 'node_modules', 'playwright', 'index.js')
    tried.push(p)
    if (existsSync(p)) return pick(await import(pathToFileURL(p).href))
  }
  try {
    const req = createRequire(import.meta.url)
    const { execSync } = await import('node:child_process')
    const g = execSync('npm root -g', { encoding: 'utf8' }).trim()
    const p = path.join(g, 'playwright', 'index.js')
    if (existsSync(p)) return pick(await import(pathToFileURL(p).href))
    void req
  } catch (e) { /* fall through to the error below */ }
  throw new Error(
    'playwright not found. Install it in the project (`npm i -D playwright && npx playwright install chromium`) ' +
    'or globally (`npm i -g playwright`).',
  )
}

const argv = process.argv.slice(2)
const flag = (n, d) => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? argv[i + 1] : d }
const DIST = path.resolve(argv[0] || 'dist')
const JSON_OUT = argv.includes('--json')
const CONTROL = flag('--control', '')
const START = flag('--start', '')
const [SX, SY] = START ? START.split(',').map(Number) : [NaN, NaN]
if (START && (!Number.isFinite(SX) || !Number.isFinite(SY) || START.split(',').length !== 2)) throw Error('start requires x,y')
const SETTLE = Number(flag('--settle-ms', '4500'))
const TIMEOUT = Number(flag('--timeout-ms', '90000'))
if (!Number.isFinite(SETTLE) || SETTLE < 0 || !Number.isFinite(TIMEOUT) || TIMEOUT <= 0) throw Error('Invalid time budget')
const activeBrowsers = new Set()
let watchdog, timedOut=false
async function timeout() {
  timedOut=true
  console.log(JSON.stringify({dist:DIST, ok:false, inconclusive:true, reason:'probe timeout', timeoutMs:TIMEOUT}))
  const force=setTimeout(()=>process.exit(2),2000)
  await Promise.allSettled([...activeBrowsers].map(b=>b.close()))
  clearTimeout(force);process.exit(2)
}

if (!existsSync(path.join(DIST, 'index.html'))) {
  console.error(`✗ ${DIST}/index.html not found`)
  process.exit(1)
}

const chromium = await loadChromium(DIST)

/* Element names that plausibly denote an on-screen control. A whole-DOM diff is far too
   noisy: two runs routinely land on different screens and every panel shows as a
   difference. Restricting to control-ish names is what makes the signal usable. */
/* RESPONSE is only meaningful for "draggable" controls (joystick/steering-wheel type). It must be consistent with the precondition below
   Use the same regex: the earlier precondition used the broad CONTROL_RE, counting any touch profile that has a menu button as
   "has controls", while the drag target only accepted the narrow definition, so works whose probe never reached the combat screen were all misjudged as failures.
   The two definitions must be consistent. */
const DRAGGABLE_RE = /stick|joy|dpad|d-pad|thumb|pad\b|steer|wheel|move/i

const CONTROL_RE =
  /stick|joy|dpad|d-pad|thumb|pad\b|fire|shoot|btn|button|control|touch|steer|pedal|gas|brake|nitro|jump|action|move|aim|attack|dash/i

/* Record which event types every element registers, so a touch-only control is
   identifiable without guessing from source. */
const SPY = `(()=>{const m=new WeakMap();
  const orig=EventTarget.prototype.addEventListener;
  EventTarget.prototype.addEventListener=function(t,...a){
    try{ if(this instanceof Element){ if(!m.has(this)) m.set(this,new Set()); m.get(this).add(t);} }catch(e){}
    return orig.call(this,t,...a);};
  window.__evTypes=(el)=>{const s=m.get(el);return s?[...s]:[]};})()`

const SNAP = `(()=>{const out=[];
  const walk=(el)=>{ for(const c of el.children){
    const cs=getComputedStyle(c), r=c.getBoundingClientRect();
    /* Do not count pointer-events:none as "invisible": joystick shells are commonly pointer-events:none,
       and the one that actually receives events is the knob inside. Including this rule would filter the joystick out of both sample sets,
       parity would never reveal the difference — this is a genuine false negative. */
    const vis = cs.display!=='none' && cs.visibility!=='hidden' && +cs.opacity>0.05
             && r.width>8 && r.height>8;
    const cls = (typeof c.className==='string' && c.className.trim())
      ? c.className.trim().split(/\\s+/)[0] : '';
    if (vis && (c.id||cls)) out.push({
      key: c.tagName.toLowerCase()+'#'+(c.id||'')+'.'+cls,
      rect:[Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height)],
      types: window.__evTypes(c),
      pe: cs.pointerEvents,
    });
    walk(c);} };
  walk(document.body); return out;})()`

const VIEWPORTS = {
  /* the review setup: phone-size layout driven by a mouse */
  'phone-mouse':   { viewport:{width:393,height:852}, hasTouch:false, isMobile:false },
  'phone-touch':   { viewport:{width:393,height:852}, hasTouch:true, isMobile:false },
  /* the reverse pair: a touchscreen laptop is wide AND touch-capable */
  'desktop-mouse': { viewport:{width:1280,height:800}, hasTouch:false, isMobile:false },
  'hybrid-touch':  { viewport:{width:1280,height:800}, hasTouch:true, isMobile:false },
  /* landscape phone, where a stick often collides with the HUD */
  'land-touch':    { viewport:{width:852,height:393}, hasTouch:true, isMobile:false },
  'land-mouse':    { viewport:{width:852,height:393}, hasTouch:false, isMobile:false },
}

async function open(cfg) {
  const browser = await chromium.launch({
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  })
  activeBrowsers.add(browser)
  browser.on('disconnected',()=>activeBrowsers.delete(browser))
  if (!watchdog) watchdog=setTimeout(timeout,TIMEOUT)
  const page = await (await browser.newContext(cfg)).newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message.split('\n')[0].slice(0, 90)))
  await page.addInitScript(SPY)
  await page.goto(pathToFileURL(path.join(DIST, 'index.html')).href)
  await page.waitForTimeout(SETTLE)
  return { browser, page, errors }
}

/* Most works open on an attract screen and need one activation before the HUD exists. */
async function activate(page, cfg) {
  const { width, height } = cfg.viewport
  const x = Number.isFinite(SX) ? SX : width / 2
  const y = Number.isFinite(SY) ? SY : height * 0.55
  if (cfg.hasTouch) await page.touchscreen.tap(x, y)
  else await page.mouse.click(x, y)
  await page.waitForTimeout(Math.min(2500,SETTLE))
}

async function sample(name) {
  const cfg = VIEWPORTS[name]
  const { browser, page, errors } = await open(cfg)
  await activate(page, cfg)
  const items = await page.evaluate(SNAP)
  await browser.close()
  return { items, errors }
}

/* RESPONSE is a visual sample, not a gameplay assertion. Auto-demo, camera,
   particles and the knob itself can animate while player controls are broken. */
async function responds(controlSel) {
  const cfg = VIEWPORTS['phone-mouse']
  const { browser, page } = await open(cfg)
  await activate(page, cfg)

  /* Find a "draggable control". Note that the joystick in many works is a floating stick that **appears only on press**: when idle it is hidden,
     and it only shows up at the pointer position once you press on the canvas. Looking only for controls that are visible while idle will fail in the mouse profile while the touch profile
     happens to catch it, reporting a bogus "control blocked by pointer type" — this is exactly how roamforge was misjudged,
     since all five of its profiles work. So first follow what a player would do: if you can't find it, press and hold on the canvas and search again. */
  const findStick = () => page.evaluate((sel) => {
    const ok = (c) => {
      const cs = getComputedStyle(c), r = c.getBoundingClientRect()
      if (c.hidden || cs.display === 'none' || cs.visibility === 'hidden') return null
      if (r.width < 24 || r.height < 24) return null
      return { x: r.x, y: r.y, w: r.width, h: r.height }
    }
    if (sel) { const el = document.querySelector(sel); return el ? ok(el) : null }
    const re = /stick|joy|dpad|d-pad|thumb|pad\b|steer|wheel|move/i
    let best = null
    for (const c of document.querySelectorAll('*')) {
      const id = (c.id || '') + ' ' + (typeof c.className === 'string' ? c.className : '')
      if (!re.test(id)) continue
      const r = ok(c)
      if (r && (!best || r.w * r.h > best.w * best.h)) best = r
    }
    return best
  }, controlSel)

  const before = (await page.screenshot()).toString('base64')
  await page.waitForTimeout(700)
  const idle = (await page.screenshot()).toString('base64')

  let box = await findStick()
  let held = false
  if (!box) {
    /* Press and hold the lower-middle area of the canvas to summon the floating stick. Keep holding it, then drag directly from there afterwards;
       releasing makes it hide again, and a subsequent move+down won't find it. */
    await page.mouse.move(cfg.viewport.width * 0.32, cfg.viewport.height * 0.62)
    await page.mouse.down()
    held = true
    await page.waitForTimeout(280)
    box = await findStick()
    if (!box) { await page.mouse.up(); await browser.close(); return { skipped: true } }
  }

  let cx, cy
  if (held) {
    cx = cfg.viewport.width * 0.32
    cy = cfg.viewport.height * 0.62
  } else {
    cx = box.x + box.w / 2
    cy = box.y + box.h / 2
    await page.mouse.move(cx, cy)
    await page.mouse.down()
  }
  for (let i = 1; i <= 8; i++) { await page.mouse.move(cx + i * 4, cy - i * 3); await page.waitForTimeout(40) }
  await page.waitForTimeout(500)
  const dragged = (await page.screenshot()).toString('base64')
  await page.mouse.up()
  await browser.close()
  /* Record both idle and dragged changes; neither proves input-dependent world motion. */
  return { skipped: false, animated: before !== idle, changed: dragged !== idle, box, summoned: held }
}

let exitCode=2
try {
const out = { dist: DIST, checks: {}, ok: true }
const fail = (k, detail) => { out.ok = false; out.checks[k] = detail }

/* Only the phone-sized layouts are a failure when a control vanishes under the mouse:
   that layout has no keyboard legend, so the mouse user is left with nothing. At desktop
   width a mouse user still has the keyboard legend and crosshair, so hiding the stick
   there is correct — that pair is reported for information only. */
const pairs = [['phone-mouse', 'phone-touch'], ['land-mouse', 'land-touch']]
const infoPairs = [['desktop-mouse', 'hybrid-touch']]
const samples = {}
for (const name of Object.keys(VIEWPORTS)) samples[name] = await sample(name)

/* 0. STATIC — pointer-type gating in the shipped JS.
   This runs before anything that needs navigation, because the navigation is the
   weak link: the probe can only sample screens it can reach, and a work whose
   controls live three menus deep will sample a title screen, find no controls on
   either side, and satisfy every dynamic check vacuously. That is exactly how one
   work reached the market twice with `show('touch-controls', matchMedia('(pointer:
   coarse)').matches)` — on any desktop browser the whole steering/brake/nitro
   cluster simply never rendered, and the checker said ok.

   So: any matchMedia on `pointer:` / `hover:` in the bundle is reported. Most are
   fine (text hints, layout nudges), but each one has to be looked at, because the
   failure mode is a work that looks perfect and cannot be played. */
const POINTER_MQ = /matchMedia\s*\(\s*["'`][^"'`]*\((?:any-)?(?:pointer|hover)\s*:[^"'`]*["'`]\s*\)/g
/* List out, one by one for humans to read, every place in the build output that branches on pointer type — without making any determination.
   After compression, it is impossible to reliably tell whether a given branch is "control visibility" or "image quality/copy":
   The pattern that actually causes problems is `function isTouch(){return matchMedia(...).matches}`,
   while `show('touch-controls', isTouch())` is several hundred lines away. We tried static taint tracking,
   Either it misses real defects, or it fails a batch of works that only tweaked dpr — a noisy check is the same as no check at all.
   Leave the judgment to the VERDICT below: if it can reach the gameplay, use dynamic comparison; if it can't, explicitly state "unverified". */
const gating = []
for (const f of walkFiles(DIST)) {
  if (!f.endsWith('.js')) continue
  const text = fs.readFileSync(f, 'utf8')
  POINTER_MQ.lastIndex = 0
  let m
  while ((m = POINTER_MQ.exec(text))) {
    const snip = text.slice(m.index, m.index + 170).replace(/\s+/g, ' ')
    gating.push(`${path.relative(DIST, f)}: …${snip}…`)
  }
}

const pointerMedia = [...new Set(gating)].slice(0, 6)
out.checks.pointerMedia = pointerMedia.length ? pointerMedia : 'ok'

/* 1. PARITY */
const parity = []
for (const [mouseName, touchName] of pairs) {
  const mKeys = new Set(samples[mouseName].items.map((i) => i.key))
  const lost = samples[touchName].items
    .filter((i) => !mKeys.has(i.key) && CONTROL_RE.test(i.key))
    .map((i) => i.key)
  if (lost.length) parity.push({ pair: `${mouseName} vs ${touchName}`, lost })
}
if (parity.length) fail('parity', parity)
else out.checks.parity = 'ok'

const info = []
for (const [mouseName, touchName] of infoPairs) {
  const mKeys = new Set(samples[mouseName].items.map((i) => i.key))
  const lost = samples[touchName].items
    .filter((i) => !mKeys.has(i.key) && CONTROL_RE.test(i.key))
    .map((i) => i.key)
  if (lost.length) info.push({ pair: `${mouseName} vs ${touchName}`, lost })
}
if (info.length) out.checks.desktopInfo = info

/* 2. BINDING */
const touchOnly = []
for (const name of Object.keys(VIEWPORTS)) {
  for (const i of samples[name].items) {
    if (!CONTROL_RE.test(i.key)) continue
    const t = i.types || []
    if (t.some((v) => /^touch/.test(v)) && !t.some((v) => /^(pointer|mouse|click)/.test(v)))
      touchOnly.push(`${name}: ${i.key} [${t.join(',')}]`)
  }
}
if (touchOnly.length) out.checks.binding = [...new Set(touchOnly)] // candidates: delegated/global handlers or a bridge may serve them
else out.checks.binding = 'ok'

/* 3. RESPONSE */
const r = await responds(CONTROL)
const touchHadControls = samples['phone-touch'].items.some((i) => DRAGGABLE_RE.test(i.key))
if (r.skipped && touchHadControls)
  fail('response', 'At phone size, draggable controls appear for touch but disappear with a mouse. Check pointer-type rules.')
else if (r.skipped)
  out.checks.response =
    'skipped (no draggable control on the screen the probe reached — if this work has a stick ' +
    'behind a menu, pass --start x,y so the probe reaches gameplay)'
else out.checks.response = {visualChange:r.changed, idleAnimated:r.animated, box:r.box, summoned:r.summoned, gameplayVerified:false}
out.inconclusive=true
out.checks.gameplay='Project-specific input-dependent world movement and release-to-zero assertions required; screenshot differences are not proof.'

/* 3b. VERDICT — pass / fail / unverified, three states.
   The previous round stumbled precisely because it had only two states: the probe couldn't reach the gameplay screen, so parity compared two empty sets,
   The tool prints ✓, yet that work has the entire steering/brake/nitro group not rendering at all in any desktop browser,
   and it was rejected by the marketplace twice. "Not detected" is not "passed" — it must be stated separately. */
const reached = !r.skipped
if (!reached) out.inconclusive = true

/* 4. COVERAGE — Did the probe actually see the control?
   It didn't see a single one, which means it never even entered the gameplay screen, so the parity / binding checks above are comparing two
   empty sets. This is **not "found a problem", it's "not measured"** — classify it as inconclusive, same path as 3b,
   otherwise the same situation would report 1 or 2 depending on whether CONTROL_RE happened to mis-match a menu button. */
const sawControl = Object.values(samples).some((s2) => s2.items.some((i) => CONTROL_RE.test(i.key)))
if (!sawControl) {
  out.inconclusive = true
  out.checks.coverage = 'No controls appeared in any configuration. The probe did not reach gameplay, so parity and binding are unverified.'
} else {
  out.checks.coverage = `ok (saw controls in ${Object.entries(samples).filter(([, s2]) => s2.items.some((i) => CONTROL_RE.test(i.key))).length} viewport(s))`
}

const errs = Object.entries(samples).flatMap(([n, s]) => s.errors.map((e) => `${n}: ${e}`))
if (errs.length) fail('pageerror', [...new Set(errs)])

if (JSON_OUT) {
  console.log(JSON.stringify(out, null, 2))
} else {
  console.log(`${!out.ok ? '✗' : out.inconclusive ? '?' : '✓'} pointer/touch parity — ${path.basename(path.dirname(DIST))}`)
  if (out.ok && out.inconclusive) {
    console.log('   ? Unverified. Visibility and screenshots alone cannot establish player control. Assert movement in world coordinates, reset on release and gameplay state.')
    console.log('     If gameplay was not reached, use --start x,y or a game-specific entry test. Inspect delegated listeners and the compatibility bridge.')
    console.log('     Use layout constraints (max-width / max-height) to show controls, or keep them visible.')
    console.log('     Pointer events already support a mouse. A (pointer:coarse) condition can hide usable controls.')
  }
  if (out.checks.parity !== 'ok')
    for (const p of out.checks.parity) console.log(`   ✗ Controls hidden by pointer type in ${p.pair}: ${p.lost.join(' ')}`)
  if (out.checks.binding !== 'ok')
    for (const b of out.checks.binding) console.log(`   · touch-only candidate (inspect delegation/bridge): ${b}`)
  if (out.checks.response) console.log('   · response: '+JSON.stringify(out.checks.response))
  if (out.checks.desktopInfo)
    for (const p of out.checks.desktopInfo)
      console.log(`   · For reference: ${p.pair} hides ${p.lost.join(' ')} (often expected at desktop widths with keyboard controls).`)
  if (out.checks.coverage && !String(out.checks.coverage).startsWith('ok'))
    console.log(`   · Insufficient coverage: ${out.checks.coverage}`)
  if (Array.isArray(out.checks.pointerMedia)) {
    console.log('   · Pointer-type branches in the build (check whether any of these determine control visibility):')
    for (const g of out.checks.pointerMedia) console.log(`       ${g}`)
  }
  if (out.checks.pageerror) for (const e of out.checks.pageerror) console.log(`   ! ${e}`)
}
exitCode=!out.ok?1:out.inconclusive?2:0
} catch (error) {
  if (timedOut) exitCode=2
  else throw error
} finally {
  clearTimeout(watchdog)
  await Promise.allSettled([...activeBrowsers].map(b=>b.close()))
}
process.exitCode=exitCode
