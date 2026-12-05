/*
 * minitool-pipeline.mjs — the RedNote mini-tool build pipeline.
 *
 * Takes an adapted source tree and produces a container-legal offline zip:
 *   - bundles ES modules (or concatenates classic scripts) to one classic ES2017 script
 *   - lowers CSS to the Chrome 61 baseline (flex gap, min()/max()/clamp() incl. inside
 *     shorthands, logical properties, env(), color-mix(), dvh/svh/lvh)
 *   - prepends a Chrome 61 API shim (Object.fromEntries, AbortController, flatMap,
 *     roundRect, structuredClone, ResizeObserver degradation, ...)
 *   - inlines third-party licence text into index.html (".txt" cannot ship)
 *   - static self-check for container-forbidden APIs, then zips
 *
 * Used by build-minitool.mjs; also importable directly if a work needs a custom
 * `cssFix` or a generated `html`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createZip } from './zip.mjs';
/* esbuild is this skill's one external dependency — it does the ESM→IIFE bundling and the
   chrome61 CSS lowering. Everything else here is plain Node.

   Resolution matters: this script usually lives OUTSIDE the project (in the skill folder),
   so a bare `import('esbuild')` would only look next to the skill, not next to the work
   the user actually ran `npm i -D esbuild` in. Try the project root first, then fall back
   to the skill's own neighbourhood, then to a global install. */
let esbuild;
async function loadEsbuild(projectRoot) {
  if (esbuild) return esbuild;
  const roots = [];
  if (projectRoot) roots.push(path.resolve(projectRoot));
  roots.push(path.dirname(fileURLToPath(import.meta.url)));
  const tried = [];
  for (const r of roots) {
    let dir = r;
    for (;;) {
      const cand = path.join(dir, 'node_modules', 'esbuild');
      if (fs.existsSync(cand)) {
        tried.push(cand);
        try { esbuild = await import(pathToFileURL(path.join(cand, 'lib', 'main.js')).href); return esbuild; } catch (e) { /* keep looking */ }
      }
      const up = path.dirname(dir);
      if (up === dir) break;
      dir = up;
    }
  }
  try { esbuild = await import('esbuild'); return esbuild; } catch (e) { /* fall through */ }
  throw new Error(
    'esbuild is required by the mini-tool pipeline but was not found.\n' +
    '  install it next to your project:  npm i -D esbuild\n' +
    '  (searched upward from ' + roots.join(' and from ') + ')'
  );
}


export const TARGET = ['es2017', 'chrome61'];

const ALLOWED_EXT = new Set(['.html', '.css', '.js', '.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.woff', '.woff2', '.json']);

// Patterns from minitool-zip-builder references (zip-artifact-spec §3/§6, device-capabilities §7).
const FORBIDDEN = [
  ['external url', /(src|href)=["']https?:\/\//], ['css external url', /url\(\s*["']?https?:\/\//],
  ['module script', /type=["']module["']/], ['inline script', /<script(?![^>]*\bsrc=)[^>]*>[^<]*\S[^<]*<\/script>/],
  ['inline handler', /\son(?:click|load|error|change|input|submit|focus|blur|key[a-z]+|mouse[a-z]+|touch[a-z]+|pointer[a-z]+|animation[a-z]+|transition[a-z]+|drag[a-z]*|drop|scroll|wheel|contextmenu|select|toggle|abort|play|pause|ended|resize)\s*=["']/i], ['javascript: uri', /["']javascript:/i],
  ['eval', /\beval\s*\(/], ['new Function', /new Function\s*\(/], ['WebAssembly', /WebAssembly\./],
  ['fetch', /\bfetch\s*\(/], ['XMLHttpRequest', /XMLHttpRequest/], ['WebSocket', /new WebSocket\s*\(/],
  ['EventSource', /new EventSource\s*\(/], ['RTCPeerConnection', /RTCPeerConnection/],
  ['Worker', /new (Shared)?Worker\s*\(/], ['serviceWorker', /serviceWorker\.register/],
  ['window.open', /window\.open\s*\(/], ['window.prompt', /window\.prompt\s*\(/],
  ['requestFullscreen', /requestFullscreen/], ['clipboard', /navigator\.clipboard/], ['execCommand', /execCommand\s*\(\s*["'](copy|cut|paste)/],
  ['geolocation', /geolocation/], ['device sensors', /Device(Motion|Orientation)Event|['"]device(motion|orientation)['"]/],
  ['navigator hardware', /navigator\.(bluetooth|usb|hid|serial|getBattery|connection|credentials|locks)\b/],
  ['storage.persist', /storage\.persist\s*\(/], ['display media', /getDisplayMedia|enumerateDevices/],
  ['location jump', /location\.(assign|replace)\s*\(|location\.href\s*=/],
  ['import statement', /^\s*import\s.+from\s/m], ['export statement', /^\s*export\s/m],
  ['ES2020 optional chaining', /[a-zA-Z_)\]]\?\.[a-zA-Z_[(]/], ['ES2020 nullish', /[)\]\w]\s*\?\?\s*[\w(\[]/],
  ['base tag', /<base\s/], ['iframe/object', /<(iframe|object)[\s>]/], ['download link', /<a[^>]*\sdownload[\s>=]/],
  ['target=_blank', /target=["']_blank["']/], ['csp meta', /http-equiv=["']Content-Security-Policy/],
];

export const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const sizeOf = (f) => fs.statSync(f).size;

/** Flex gap fallback layer: Chrome 61 has no flex gap, so emit `html.no-flex-gap <sel> > * + *` margins. */
export function gapFallbacks(text) {
  /* Mini-tool build: the fallback layer must be **generated separately per breakpoint**, and it must look at the display that is **actually in effect** at that breakpoint.
   *
   * The earlier implementation had two silent errors:
   *   1) It only recognized rules that "declare display:flex and gap together in the same rule". Responsive styles usually override only
   *      `gap:` inside a media query (without repeating display), so these overrides are either invisible, or get applied unconditionally to all breakpoints —
   *      desktop gets the mobile spacing, or vice versa.
   *   2) The generated layer is appended flat at the end of the stylesheet without media queries, so even when the value is correct it takes effect across breakpoints.
   * There is one more detail: `gap` leaves no gap for `display:none`'s flex item, but `> * + *` still adds margin to
   *      following elements — after the icon is hidden on a narrow screen, an extra stretch of indentation appears out of nowhere. Here, for selectors whose display at that breakpoint
   *      is not flex, no fallback is emitted at all.
   */
  const ctxs = new Map();            // Media query prelude ('' = base layer) → Map<selector, state>
  const re = /(@media[^{]+\{)|([^{}@]+)\{([^{}]*)\}|(\})/g;
  const stack = [];
  let m;
  while ((m = re.exec(text))) {
    if (m[1]) { stack.push(m[1].replace(/\{$/, '').trim()); continue; }
    if (m[4]) { stack.pop(); continue; }
    const sel = (m[2] || '').trim(), body = m[3] || '';
    if (!sel || sel.startsWith('@') || sel.includes('no-flex-gap')) continue;
    const key = stack.join(' and ');
    if (!ctxs.has(key)) ctxs.set(key, new Map());
    const map = ctxs.get(key);
    const cur = map.get(sel) || {};
    const disp = /display\s*:\s*([a-z-]+)/.exec(body);
    if (disp) cur.display = disp[1];
    const gap = /(?:^|;)\s*(?:row-)?gap\s*:\s*([^;]+)/.exec(body);
    if (gap) cur.gap = gap[1].trim();
    if (/flex-direction\s*:\s*([a-z-]+)/.test(body)) cur.dir = /flex-direction\s*:\s*([a-z-]+)/.exec(body)[1];
    if (/flex-wrap\s*:\s*([a-z-]+)/.test(body)) cur.wrap = /flex-wrap\s*:\s*([a-z-]+)/.exec(body)[1];
    map.set(sel, cur);
  }

  const base = ctxs.get('') || new Map();
  const emit = (map, prelude) => {
    const lines = [];
    for (const [sel, own] of map) {
      // The state that finally takes effect at this breakpoint = base layer + this breakpoint's overrides
      const b = base.get(sel) || {};
      const st = { ...b, ...own };
      if (!st.gap) continue;
      const sels0 = sel.split(',').map((x) => 'html.no-flex-gap ' + x.trim() + ' > * + *').join(', ');
      if (!/^(inline-)?flex$/.test(st.display || '')) {
        /* At this breakpoint it is no longer flex (e.g. narrow screens switch to display:block). That margin from the base layer
           does not disappear on its own; it must be explicitly zeroed out in this breakpoint, otherwise an extra chunk of indentation appears out of nowhere. */
        if (prelude && /^(inline-)?flex$/.test(b.display || '')) lines.push(`${sels0} { margin-left: 0; margin-top: 0; }`);
        continue;
      }
      const parts = String(st.gap).split(/\s+/);
      const rowGap = parts[0], colGap = parts[1] || parts[0];
      const sels = sel.split(',').map((x) => 'html.no-flex-gap ' + x.trim() + ' > * + *').join(', ');
      /* Only emit the side that actually needs it. Emitting one extra `margin-left: 0` looks harmless, but it actually wipes out the one the child item wrote itself
         `margin: X auto` centering (only the other side's auto is left, so the element gets pushed to one end of the container) — the page throws no error,
         and probes can't detect it either; it only shows up in the no-flex-gap tier as a whole block shifted to one side. The default value is already 0, so there's no need to explicitly zero it out;
         only when **the same selector changes its main-axis direction** do you need to zero out the side that was set in the previous breakpoint. */
      const flipped = prelude && base.get(sel) && /^(inline-)?flex$/.test((base.get(sel).display) || '')
        && (base.get(sel).dir === 'column') !== (st.dir === 'column');
      if (st.dir === 'column') {
        lines.push(`${sels} { margin-top: ${rowGap};${flipped ? ' margin-left: 0;' : ''} }`);
        continue;
      }
      if (st.wrap === 'wrap') {
        /* A wrapping container can't just be given margin-top on `> * + *` — that way **item 1** in the same row has no top margin while
           the rest do, so within a single row they get offset by one line gap (not a "staircase", but item 1 sticking out higher on its own).
           Switch to the standard negative-margin approach: give all child items a uniform top margin, and have the container itself cancel out the extra one. */
        const allKids = sel.split(',').map((x) => 'html.no-flex-gap ' + x.trim() + ' > *').join(', ');
        const conts = sel.split(',').map((x) => 'html.no-flex-gap ' + x.trim()).join(', ');
        lines.push(`${sels} { margin-left: ${colGap}; }`);
        lines.push(`${allKids} { margin-top: ${rowGap}; }`);
        lines.push(`${conts} { margin-top: -${rowGap}; }`);
        continue;
      }
      lines.push(`${sels} { margin-left: ${colGap};${flipped ? ' margin-top: 0;' : ''} }`);
    }
    if (!lines.length) return '';
    return prelude ? `@media ${prelude} {\n${lines.join('\n')}\n}` : lines.join('\n');
  };

  const out = [emit(base, '')];
  for (const [prelude, map] of ctxs) {
    if (!prelude) continue;
    // Only re-emit for selectors that **actually changed gap / display / direction / wrapping in this breakpoint**
    const changed = new Map();
    for (const [sel, own] of map)
      if (own.gap || own.display || own.dir || own.wrap) changed.set(sel, own);
    if (changed.size) out.push(emit(changed, prelude.replace(/^@media\s*/, '')));
  }
  return out.filter(Boolean).join('\n');
}

/** Chrome 61 has no min()/max()/clamp(): emit a static declaration before each one.
 *  min(A, B) on width/height → "prop: A; max-prop: B" (A fluid, B the px cap); otherwise the px argument.
 *  max(A, B) → the px argument (+ min-prop); clamp(a, b, c) → the middle (fluid) argument. */
/** Replace **every** min()/max()/clamp() in the value with a static fallback value; handle nested ones too. Return null if it can't be resolved. */
function flattenMath(value) {
  let out = value, guard = 0;
  while (/\b(min|max|clamp)\(/.test(out)) {
    if (++guard > 12) return null;                  // Defend against malformed input
    const next = nestedMathFallback(out);
    if (!next || next === out) return null;
    out = next;
  }
  return out;
}

export function cssMathFallbacks(text) {
  return text.replace(/(^|[;{\s])([a-z-]+)\s*:\s*([^;{}]*\b(?:min|max|clamp)\([^;{}]*)(?=;|\})/g, (all, pre, prop, value) => {
    if (/^(--|font-family)/.test(prop) || /calc\([^)]*\b(min|max|clamp)\(/.test(value)) return all;
    const m = /^(min|max|clamp)\(([^()]*)\)$/.exec(value.trim());
    if (m) {
      // The whole value is a single flat math function: give a more fitting fallback according to the property's semantics (width/height can use a min-/max- pair)
      const fn = m[1], args = m[2].split(',').map((a) => a.trim());
      const px = args.find((a) => /px$/.test(a));
      let fallback = '';
      if (fn === 'clamp' && args.length === 3) fallback = `${prop}:${args[1]};`;
      else if (fn === 'min' && (prop === 'width' || prop === 'height') && px) {
        const fluid = args.find((a) => a !== px) || px;
        fallback = `${prop}:${fluid};max-${prop}:${px};`;
      } else if (fn === 'max' && (prop === 'width' || prop === 'height') && px) {
        const fluid = args.find((a) => a !== px) || px;
        fallback = `${prop}:${fluid};min-${prop}:${px};`;
      } else fallback = `${prop}:${px || args[0]};`;
      return pre + fallback + prop + ':' + value;
    }
    /* Mini-tool build: when a math function is inside a shorthand (padding: 36px clamp(24px,5vw,80px)) or nested,
       the whole-value regex above won't match it. Chrome 61 doesn't recognize clamp(), so **the entire declaration is dropped** —
       the page won't throw an error; the padding/spacing simply disappears entirely, and the probe can't detect it either. Here we take each math function inside the value
       and flatten it one by one into a static value as a fallback declaration placed before it, then keep the original declaration for newer engines. */
    const flat = flattenMath(value.trim());
    if (!flat || flat === value.trim()) return all;
    return pre + prop + ':' + flat + ';' + prop + ':' + value;
  });
}

/** PC simulator injects --safe-area-inset-* instead of env(): wrap every env() so both work (cross-platform-h5 §3). */
export function cssSafeArea(text) {
  /* Mini-tool build: only rewrite env() inside declarations, **skip the condition part of @supports**.
     Once the env() in a condition is rewritten to var(--x, env(...)), Chrome 61 recognizes var(),
     so `@supports (padding: env(safe-area-inset-top))` is always true —
     the author's feature detection silently fails, and old engines take the branch that was supposed to be skipped. */
  const rewrite = (chunk) => chunk.replace(
    /(?<!var\(--safe-area-inset-(?:top|bottom|left|right),\s*)env\(safe-area-inset-(top|bottom|left|right)(?:\s*,\s*([^)]+))?\)/g,
    (all, side, def) => `var(--safe-area-inset-${side}, env(safe-area-inset-${side}, ${def || '0px'}))`);

  let out = '', i = 0;
  const re = /@supports[^{]*/g; let m;
  while ((m = re.exec(text))) {
    out += rewrite(text.slice(i, m.index));   // Regular sections are rewritten as usual
    out += m[0];                              // @supports conditions are preserved as-is
    i = m.index + m[0].length;
  }
  return out + rewrite(text.slice(i));
}

/** Re-declare custom properties on `[data-xhs-orientation-root]` whenever `:root` or `html`
 *  defines aliases (e.g. `--top`, `--left`, `--right`, `--bottom`) referencing `--paean-chrome-inset-*`,
 *  `--paean-safe-*`, or `--safe-area-inset-*`. Without this, CSS resolves `var(...)` at `:root`
 *  using portrait values and `[data-xhs-orientation-root]` inherits `--top: 86px, --left: 0px`
 *  in software landscape instead of re-evaluating its inline `--paean-chrome-inset-top: 0px` and
 *  `--paean-chrome-inset-left: 86px`. */
export function cssStageInsetAliases(text) {
  const rootRules = /([^{}]+)\{([^{}]*)\}/g;
  const declarations = /(?:^|;)\s*(--[\w-]+)\s*:\s*([^;{}]+)/g;
  const aliases = new Set();
  function hasRoot(selector) {
    return selector.replace(/\/\*[\s\S]*?\*\//g, '').split(',').some(s => /^(?:html|:root)$/.test(s.trim()));
  }
  for (const [, selector, body] of text.matchAll(rootRules)) {
    if (!hasRoot(selector)) continue;
    for (const [, prop, value] of body.matchAll(declarations)) {
      if (!/^--(?:paean-|xhs-|safe-area-inset-)/.test(prop) &&
          /--(?:paean-chrome-inset-|paean-safe-|safe-area-inset-)|env\(\s*safe-area-inset-/.test(value)) {
        aliases.add(prop);
      }
    }
  }
  if (!aliases.size) return text;
  // Insert beside each source rule so comments and conditional overrides
  // retain their original cascade, including a later literal (e.g. 0px).
  return text.replace(rootRules, (rule, selector, body) => {
    if (!hasRoot(selector)) return rule;
    const props = [...body.matchAll(declarations)]
      .filter(([, prop]) => aliases.has(prop))
      .map(([, prop, value]) => prop + ':' + value + ';');
    return props.length ? rule + '\n[data-xhs-orientation-root]{' + props.join('') + '}' : rule;
  });
}

/** Scan a declaration value for a top-level min()/max()/clamp() that the flat matcher above
 *  cannot see (nested calc()/var()), and emit a static first value so Chrome 61 keeps something.
 *  clamp(a,b,c) → a · min/max(...) → the px argument, else the first one. */
function nestedMathFallback(value) {
  const i = value.search(/\b(min|max|clamp)\(/);
  if (i < 0) return null;
  const fn = /\b(min|max|clamp)\(/.exec(value.slice(i))[1];
  let depth = 0, start = i + fn.length, end = -1;
  for (let k = start; k < value.length; k++) {
    if (value[k] === '(') depth++;
    else if (value[k] === ')') { depth--; if (depth === 0) { end = k; break; } }
  }
  if (end < 0) return null;
  const inner = value.slice(start + 1, end);
  const args = []; let d = 0, last = 0;
  for (let k = 0; k < inner.length; k++) {
    if (inner[k] === '(') d++;
    else if (inner[k] === ')') d--;
    else if (inner[k] === ',' && d === 0) { args.push(inner.slice(last, k).trim()); last = k + 1; }
  }
  args.push(inner.slice(last).trim());
  const pick = fn === 'clamp' ? args[0] : (args.find((a) => /^[\d.]+px$/.test(a)) || args[0]);
  if (!pick || /\b(min|max|clamp)\(/.test(pick)) return null;
  return value.slice(0, i) + pick + value.slice(end + 1);
}

/** Chrome 61 (and everything before Chrome 111) has no color-mix(): the whole declaration is
 *  dropped, so a border or shadow painted with one simply disappears. Substitute a flat colour —
 *  the mix's own first colour, which is the accent the author was tinting. */
function colorMixFallback(value) {
  const i = value.indexOf('color-mix(');
  if (i < 0) return null;
  let depth = 0, start = i + 'color-mix'.length, end = -1;
  for (let k = start; k < value.length; k++) {
    if (value[k] === '(') depth++;
    else if (value[k] === ')') { depth--; if (depth === 0) { end = k; break; } }
  }
  if (end < 0) return null;
  const inner = value.slice(start + 1, end);
  const args = []; let d = 0, last = 0;
  for (let k = 0; k < inner.length; k++) {
    if (inner[k] === '(') d++;
    else if (inner[k] === ')') d--;
    else if (inner[k] === ',' && d === 0) { args.push(inner.slice(last, k).trim()); last = k + 1; }
  }
  args.push(inner.slice(last).trim());
  const colours = args.slice(1).map((a) => a.replace(/\s+-?[\d.]+%\s*$/, '').trim());
  const pick = colours.find((c) => c && c !== 'transparent') || colours[0];
  if (!pick || /color-mix\(/.test(pick)) return null;
  return value.slice(0, i) + pick + value.slice(end + 1);
}

/** Chrome 61 has neither dvh/svh/lvh nor nested math functions, and esbuild collapses the
 *  "same property twice" fallbacks authors write by hand. This runs AFTER the bundle, so the
 *  twin declaration it emits survives into the shipped CSS (css-compatibility §2, §4). */
/* Mini-tool build: Chrome 61 doesn't recognize logical properties (margin-inline / padding-block / border-inline-start …).
   esbuild only splits `inset` and outputs the rest as-is — the whole declaration is dropped on old engines, the page doesn't error, the spacing is just gone.
   This work only uses ltr, so inline→left/right and block→top/bottom are equivalent. */
const LOGICAL_AXIS = { inline: ['left', 'right'], block: ['top', 'bottom'] };
const LOGICAL_EDGE = { 'inline-start': 'left', 'inline-end': 'right', 'block-start': 'top', 'block-end': 'bottom' };

function logicalFallback(prop, value) {
  const m = /^(margin|padding|border|scroll-margin|scroll-padding)-(inline|block)(?:-(start|end))?$/.exec(prop);
  if (!m) return null;
  const [, base, axis, edge] = m;
  // !important must be carried over verbatim onto each fallback, and must not be treated as part of the value during splitting
  let v = value.trim(), bang = '';
  const bm = /\s*!important\s*$/i.exec(v);
  if (bm) { bang = ' !important'; v = v.slice(0, bm.index).trim(); }
  if (edge) {
    const side = LOGICAL_EDGE[axis + '-' + edge];
    return base === 'border' ? `border-${side}:${v}${bang};` : `${base}-${side}:${v}${bang};`;
  }
  const [s1, s2] = LOGICAL_AXIS[axis];
  // The value of border-inline / border-block is **a whole border shorthand** (width style color),
  // not "start-value end-value"; you must never split it on spaces — splitting it produces garbage like border-bottom:solid.
  if (base === 'border') return `border-${s1}:${v}${bang};border-${s2}:${v}${bang};`;
  // It is the margin/padding shorthand that takes 1 value (both sides the same) or 2 values (start/end).
  const parts = v.split(/\s+/);
  const a = parts[0], b = parts.length > 1 ? parts[1] : parts[0];
  return `${base}-${s1}:${a}${bang};${base}-${s2}:${b}${bang};`;
}

export function cssLatePropertyFallbacks(text) {
  return text.replace(/(^|[;{\s])([a-z-]+)\s*:\s*([^;{}]+?)(?=\s*[;}])/g, (all, pre, prop, value) => {
    if (prop.startsWith('--')) return all;
    let fallback = value;
    // Flat min()/max()/clamp() already got a fallback from cssMathFallbacks; only nested ones are left.
    if (/\b(min|max|clamp)\([^()]*\(/.test(value)) {
      const lowered = nestedMathFallback(value);
      if (!lowered) return all;
      fallback = lowered;
    } else if (/\b(min|max|clamp)\(/.test(value)) {
      return all;
    }
    if (/\b\d*\.?\d+(dvh|svh|lvh)\b/.test(fallback)) fallback = fallback.replace(/(\d*\.?\d+)(dvh|svh|lvh)\b/g, '$1vh');
    if (/color-mix\(/.test(fallback)) { const flat = colorMixFallback(fallback); if (flat) fallback = flat; }
    const logical = logicalFallback(prop, fallback);
    if (logical) return pre + logical + prop + ':' + value;
    if (fallback === value) return all;
    return pre + prop + ':' + fallback + ';' + prop + ':' + value;
  });
}

/** assets/config.js: build-time config on window[global] + flex-gap behaviour detection (css-compatibility §4). */
export function configScript(global, config) {
  return `// Build-time configuration for the RedNote mini-tool container.
window.${global} = ${JSON.stringify(config)};
(function () {
  // Flex gap behaviour detection (Chrome 61 baseline has none): measure a real flex column.
  try {
    var flex = document.createElement('div');
    flex.style.cssText = 'position:absolute;visibility:hidden;display:flex;flex-direction:column;row-gap:1px';
    flex.appendChild(document.createElement('div')); flex.appendChild(document.createElement('div'));
    document.body.appendChild(flex);
    var ok = flex.scrollHeight === 1;
    flex.parentNode.removeChild(flex);
    if (!ok) document.documentElement.className += ' no-flex-gap';
  } catch (e) { document.documentElement.className += ' no-flex-gap'; }
})();
`;
}

/** Static self-check of a dist directory. Returns a list of problem strings (empty = pass). */
export function selfCheck(dist) {
  const problems = [];
  for (const f of walk(dist)) {
    const rel = path.relative(dist, f);
    const ext = path.extname(f).toLowerCase();
    if (path.basename(f).startsWith('.')) problems.push('hidden file: ' + rel);
    if (!ALLOWED_EXT.has(ext)) problems.push('disallowed file type: ' + rel);
    if (['.js', '.css', '.html'].includes(ext)) {
      const t = fs.readFileSync(f, 'utf8');
      for (const [name, re] of FORBIDDEN) if (re.test(t)) problems.push(`${name} in ${rel}`);
      /* A bundler cannot resolve `import(variable)` / `require(variable)`; esbuild lowers it to
         `__require(x)`, which throws in the browser. Upstream usually wraps such probes in a
         try/catch or `.catch(() => null)` as an "optional dependency", so the throw is swallowed
         and the work degrades **silently** to its built-in placeholders — no error, no blank
         screen, and it passes every other check. `__require(` is the only trace left in the
         artifact, so fail the build on it. Fix by making the specifier a literal, or by building
         a static registry module. */
      if (ext === '.js' && /__require\s*\(/.test(t)) {
        problems.push(`unbundled dynamic import in ${rel} — specifier must be a literal, or the work degrades silently at runtime`);
      }
    }
  }
  if (!fs.existsSync(path.join(dist, 'index.html'))) problems.push('index.html missing at dist root');
  return problems;
}

/**
 * opts:
 *   root      game directory (contains src/, dist/ and the zip)
 *   name      zip base name → `${name}-minitool.zip`
 *   minifyIdentifiers  rename locals too (only worth it for multi-MiB bundles)
 *   alias     optional bare-specifier map, e.g. { three: 'lib/three.module.js' } (import-map replacement)
 *   entry     JS entry relative to src/ (ES modules), OR
 *   scripts   ordered list of classic scripts relative to src/ (concatenated, then lowered to ES2017)
 *   css       ordered list of CSS entries relative to src/ (bundled, @import resolved)
 *   cssFix    optional (text) => text applied after bundling (e.g. rewrite font urls)
 *   copy      [[srcRel, distRel], ...] static assets
 *   config    { global, values } written to assets/config.js
 *   html      index.html contents (must load ./assets/config.js then ./assets/app.js as classic scripts)
 */

/* Chrome 61 baseline patch: prepend this block to every build artifact.
 *
 * The trigger: after removing all globals that postdate Chrome 61 and then loading the artifact, 15 of the 54 works **failed to start on the spot** —
 * `Object.fromEntries`, `AbortController`, `flatMap`, and `roundRect` are the worst-hit areas,
 * and in most cases they sit at the module top level or on the startup chain, so the consequence is a white screen / loading that never finishes, not "one feature is broken".
 * The three Playwright tiers run modern Chromium, which can never surface this layer.
 *
 * Everything is written as "leave it alone if it exists natively" and only fills in the few that are missing; behavior on modern engines is unchanged. */
/* ---------------------------------------------------------------------------
 * Startup fallback (assets/boot-guard.js)
 *
 * The same defect report keeps coming in over and over: "mini-tool functional defect, possibly the page buttons can't be clicked".
 * The root cause reproduced in testing isn't input events, but **an uncaught exception thrown on the startup chain**:
 * The entry point of these works is one whole block of top-level code — create the renderer, compile the shaders, read the save data,
 * and only at the end does it call addEventListener to wire up the UI. If any step in between throws, the module aborts right there,
 * HTML has long finished rendering, so the reviewer sees "a complete interface where not a single button responds",
 * and there is no indication on screen at all — it simply looks like missing functionality.
 *
 * The step that triggers this most often is new THREE.WebGLRenderer(): when the review machine has no GPU / the GPU is on a blacklist /
 * hardware acceleration is turned off, WebGL context creation fails and throws an exception directly. In full-scale testing, 21 of the 56 works
 * become dead pages because of this.
 *
 * Here we install a fallback **before all business scripts**: if an uncaught exception occurs within the startup window and the page has indeed
 * stalled (rAF no longer produces frames), replace the silent deadlock with an understandable message.
 * Only show it when there is "an exception" and it is "genuinely not running", to avoid false positives on normal works.
 * --------------------------------------------------------------------------- */
/* The entry bundle only reaches this line after running all the way to the end. When a top-level exception is thrown, the module aborts on the spot and this line never runs,
   so boot-guard can "precisely" determine that the startup chain is broken — no more relying on heuristics such as rAF. */
const APP_DONE_MARK = '\n;try{window.__minitoolAppDone=true}catch(e){}\n';

const bootGuardSource = (needsWebGL) => `(function(){
  var NEEDS_WEBGL = ${needsWebGL ? 'true' : 'false'};
  if (window.__minitoolBootGuard) return;
  window.__minitoolBootGuard = true;

  var BOOT_WINDOW = 20000;   /* Startup window: exceptions after this point count as runtime issues and do not take over the screen */
  var SETTLE = 1800;         /* Observe for this long after an error to confirm whether it has really stalled */
  var t0 = Date.now(), shown = false, frames = 0, checking = false;

  /* Liveness signal: works that actually run keep producing animation frames; those that crash at startup do not. */
  var raf = window.requestAnimationFrame;
  if (typeof raf === 'function') {
    window.requestAnimationFrame = function(cb){
      return raf.call(window, function(t){ frames++; return cb(t); });
    };
  }

  var GENERIC = '\\u672c\\u4f5c\\u5728\\u8fd9\\u53f0\\u8bbe\\u5907\\u4e0a\\u6ca1\\u80fd\\u542f\\u52a8\\u5b8c\\u6210\\u3002'
    + '\\u53ef\\u80fd\\u662f\\u6d4f\\u89c8\\u5668\\u5185\\u6838\\u7248\\u672c\\u8fc7\\u4f4e\\uff0c\\u6216\\u56fe\\u5f62\\u80fd\\u529b\\u53d7\\u9650\\u3002';
  var NOGL = '\\u672c\\u4f5c\\u9700\\u8981 WebGL \\u624d\\u80fd\\u8fd0\\u884c\\uff0c\\u5f53\\u524d\\u8bbe\\u5907\\u6ca1\\u6709\\u53ef\\u7528\\u7684 WebGL \\u652f\\u6301\\u3002'
    + '\\u8bf7\\u5728\\u7cfb\\u7edf\\u6216\\u6d4f\\u89c8\\u5668\\u8bbe\\u7f6e\\u91cc\\u5f00\\u542f\\u786c\\u4ef6\\u52a0\\u901f\\uff0c\\u6216\\u6362\\u4e00\\u53f0\\u8bbe\\u5907\\u518d\\u8bd5\\u3002';

  function paint(msg){
    if (shown) return;
    /* Do not layer another message on top when the work itself already provides a more specific one */
    if (document.querySelector('[role="alert"]')) { shown = true; return; }
    shown = true;
    try {
      var box = document.createElement('div');
      box.setAttribute('role','alert');
      box.setAttribute('data-boot-guard','1');
      box.style.cssText = 'position:fixed;left:0;top:0;right:0;bottom:0;z-index:2147483647;'
        + 'display:-webkit-box;display:-webkit-flex;display:flex;-webkit-box-align:center;'
        + '-webkit-align-items:center;align-items:center;-webkit-box-pack:center;'
        + '-webkit-justify-content:center;justify-content:center;'
        + 'padding:28px;margin:0;text-align:center;line-height:1.8;font-size:15px;'
        + 'color:#f2e6d2;background:#161311;'
        + 'font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif';
      box.textContent = msg;
      var host = document.body || document.documentElement;
      if (host) host.appendChild(box);
      else document.addEventListener('DOMContentLoaded', function(){
        (document.body||document.documentElement).appendChild(box);
      });
    } catch (e) {}
  }

  function noWebGL(){
    try {
      var c = document.createElement('canvas');
      return !(c.getContext('webgl2') || c.getContext('webgl') || c.getContext('experimental-webgl'));
    } catch (e) { return true; }
  }

  function onFail(text){
    if (shown || checking) return;
    if (Date.now() - t0 > BOOT_WINDOW) return;   /* Runtime exceptions do not take over the screen */
    /* Probing WebGL once directly is more reliable than matching error text: the error may come from the next line that it crashed. */
    var msg = (noWebGL() || /webgl|graphics context|gpu/i.test(String(text||''))) ? NOGL : GENERIC;
    checking = true;
    var mark = frames;
    setTimeout(function(){
      checking = false;
      /* The entry bundle finished running and is still producing frames = the work is alive, that error is irrelevant, don't disturb the player.
         The entry bundle didn't finish running = the top-level sequence aborted, the UI will never connect, a prompt must be shown regardless of whether the screen is updating
         (A ticker in libraries like PixiJS keeps producing frames even after renderer creation fails, so checking only rAF will miss this.) */
      if (window.__minitoolAppDone && frames - mark > 2) return;
      paint(msg);
    }, SETTLE);
  }

  /* The most common and completely certain kind of failure: the work needs WebGL, and the device doesn't have it.
     Here we don't wait for an error or check rAF — if it's needed but missing, it can't run, so just show an accurate prompt.
     (A ticker in libraries like PixiJS keeps producing frames even after renderer creation fails, so relying solely on liveness detection will miss this.) */
  function checkWebGL(){ if (NEEDS_WEBGL && noWebGL()) paint(NOGL); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', checkWebGL);
  else checkWebGL();

  window.addEventListener('error', function(e){
    onFail(e && (e.message || (e.error && e.error.message)));
  });
  window.addEventListener('unhandledrejection', function(e){
    var r = e && e.reason;
    onFail(r && (r.message || r));
  });
})();`

const BASELINE_SHIM = `(function(){
  if (typeof Object.fromEntries !== 'function') Object.fromEntries = function (it) {
    var o = {}, a = Array.isArray(it) ? it : Array.prototype.slice.call(it);
    for (var i = 0; i < a.length; i++) o[a[i][0]] = a[i][1];
    return o;
  };
  if (typeof Object.hasOwn !== 'function') Object.hasOwn = function (o, k) {
    return Object.prototype.hasOwnProperty.call(o, k);
  };
  function def(proto, name, fn) {
    if (typeof proto[name] !== 'function')
      Object.defineProperty(proto, name, { value: fn, writable: true, configurable: true });
  }
  def(Array.prototype, 'flat', function flat(d) {
    d = d === undefined ? 1 : Math.floor(d) || 0;
    var out = [];
    (function walk(a, depth) {
      for (var i = 0; i < a.length; i++) {
        if (Array.isArray(a[i]) && depth > 0) walk(a[i], depth - 1);
        else if (i in a) out.push(a[i]);
      }
    })(this, d);
    return out;
  });
  def(Array.prototype, 'flatMap', function flatMap(fn, thisArg) {
    var out = [];
    for (var i = 0; i < this.length; i++) {
      if (!(i in this)) continue;
      var v = fn.call(thisArg, this[i], i, this);
      if (Array.isArray(v)) out.push.apply(out, v); else out.push(v);
    }
    return out;
  });
  function at(n) {
    n = Math.trunc(n) || 0;
    if (n < 0) n += this.length;
    return (n < 0 || n >= this.length) ? undefined : this[n];
  }
  def(Array.prototype, 'at', at);
  def(String.prototype, 'at', at);
  def(String.prototype, 'replaceAll', function replaceAll(a, b) {
    if (a instanceof RegExp) {
      if (!a.flags || a.flags.indexOf('g') < 0) throw new TypeError('replaceAll must be called with a global RegExp');
      return this.replace(a, b);
    }
    return this.split(a).join(b);
  });
  def(Promise.prototype, 'finally', function (cb) {
    return this.then(
      function (v) { return Promise.resolve(cb()).then(function () { return v; }); },
      function (e) { return Promise.resolve(cb()).then(function () { throw e; }); }
    );
  });
  /* globalThis is Chrome 71. Major third-party libraries (PixiJS, etc.) use it extensively, and they often use their own
     <script src> executes earlier — so the shim must be the first script on the page, see assets/baseline.js below. */
  if (typeof window.globalThis === 'undefined') {
    try { Object.defineProperty(window, 'globalThis', { value: window, writable: true, configurable: true }); }
    catch (e) { window.globalThis = window; }
  }
  if (typeof window.queueMicrotask !== 'function')
    window.queueMicrotask = function (fn) { Promise.resolve().then(fn); };
  if (typeof window.structuredClone !== 'function') window.structuredClone = function clone(v, seen) {
    seen = seen || new Map();
    if (v === null || typeof v !== 'object') return v;
    if (seen.has(v)) return seen.get(v);
    if (v instanceof Date) return new Date(v.getTime());
    if (v instanceof RegExp) return new RegExp(v.source, v.flags);
    if (Array.isArray(v)) { var a = []; seen.set(v, a); for (var i = 0; i < v.length; i++) a[i] = clone(v[i], seen); return a; }
    if (v instanceof Map) { var m = new Map(); seen.set(v, m); v.forEach(function (x, k) { m.set(clone(k, seen), clone(x, seen)); }); return m; }
    if (v instanceof Set) { var st = new Set(); seen.set(v, st); v.forEach(function (x) { st.add(clone(x, seen)); }); return st; }
    var o = {}; seen.set(v, o);
    for (var k in v) if (Object.prototype.hasOwnProperty.call(v, k)) o[k] = clone(v[k], seen);
    return o;
  };
  /* AbortController: Three.js's DefaultLoadingManager does new on it at the module top level.
     This bundle doesn't make network requests, so as long as the shape is correct and signal can be read and have listeners attached, it's fine. */
  if (typeof window.AbortController !== 'function') {
    window.AbortSignal = window.AbortSignal || function AbortSignal() {};
    window.AbortController = function AbortController() {
      var listeners = [];
      this.signal = {
        aborted: false, reason: undefined, onabort: null,
        addEventListener: function (t, fn) { if (t === 'abort') listeners.push(fn); },
        removeEventListener: function (t, fn) { var i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); },
        dispatchEvent: function () { return true; }
      };
      var sig = this.signal;
      this.abort = function (reason) {
        if (sig.aborted) return;
        sig.aborted = true; sig.reason = reason;
        if (typeof sig.onabort === 'function') sig.onabort({ type: 'abort', target: sig });
        for (var i = 0; i < listeners.length; i++) listeners[i]({ type: 'abort', target: sig });
      };
    };
  }
  /* ResizeObserver (Chrome 64): can't be truly polyfilled (can't detect non-window size changes),
     but a bare new would break the entire startup chain. Degrade to "fire the callback once on window resize / orientation change",
     enough to keep code that depends on it for layout alive; when a native implementation exists, this shim won't take effect. */
  if (typeof window.ResizeObserver !== 'function') {
    window.ResizeObserver = function ResizeObserver(cb) {
      var targets = [], self = this, timer = 0;
      function fire() {
        clearTimeout(timer);
        timer = setTimeout(function () {
          if (!targets.length) return;
          var entries = targets.map(function (t) {
            var r = t.getBoundingClientRect ? t.getBoundingClientRect() : { width: 0, height: 0 };
            return { target: t, contentRect: r,
                     borderBoxSize: [{ inlineSize: r.width, blockSize: r.height }],
                     contentBoxSize: [{ inlineSize: r.width, blockSize: r.height }] };
          });
          try { cb(entries, self); } catch (e) {}
        }, 60);
      }
      this.observe = function (t) { if (t && targets.indexOf(t) < 0) { targets.push(t); fire(); } };
      this.unobserve = function (t) { var i = targets.indexOf(t); if (i >= 0) targets.splice(i, 1); };
      this.disconnect = function () { targets = []; clearTimeout(timer); };
      window.addEventListener('resize', fire);
      window.addEventListener('orientationchange', fire);
    };
  }
  if (window.CanvasRenderingContext2D) def(CanvasRenderingContext2D.prototype, 'roundRect', function (x, y, w, h, r) {
    var rr = Array.isArray(r) ? r : [r === undefined ? 0 : r];
    var tl = +rr[0] || 0, tr = rr.length > 1 ? +rr[1] || 0 : tl,
        br = rr.length > 2 ? +rr[2] || 0 : tl, bl = rr.length > 3 ? +rr[3] || 0 : tr;
    var m = Math.min(Math.abs(w), Math.abs(h)) / 2;
    tl = Math.min(tl, m); tr = Math.min(tr, m); br = Math.min(br, m); bl = Math.min(bl, m);
    this.moveTo(x + tl, y);
    this.arcTo(x + w, y, x + w, y + h, tr);
    this.arcTo(x + w, y + h, x, y + h, br);
    this.arcTo(x, y + h, x, y, bl);
    this.arcTo(x, y, x + w, y, tl);
    this.closePath();
  });
})();
`;

export async function buildMinitool(opts) {
  await loadEsbuild(opts.root);
  const SRC = opts.srcDir ? path.resolve(opts.srcDir) : path.join(opts.root, 'src');
  const DIST = opts.distDir ? path.resolve(opts.distDir) : path.join(opts.root, 'dist');
  const ZIP = path.join(opts.root, `${opts.name}-minitool.zip`);

  fs.rmSync(DIST, { recursive: true, force: true });
  fs.mkdirSync(path.join(DIST, 'assets'), { recursive: true });

  // 1. JS: one classic ES2017 script — either an ES-module bundle or a concatenation of classic scripts
  if (opts.scripts) {
    const joined = opts.scripts.map((f) => `/* ---- ${f} ---- */\n${fs.readFileSync(path.join(SRC, f), 'utf8')}\n;`).join('\n');
    const js = await esbuild.transform(joined, {
      loader: 'js', target: TARGET, charset: 'utf8', legalComments: 'none',
      minifySyntax: true, minifyWhitespace: true, minifyIdentifiers: false, supported: { 'top-level-await': false },
    });
    for (const w of js.warnings) console.log('esbuild warning:', w.text, w.location ? `(line ${w.location.line}: ${w.location.lineText.trim().slice(0, 100)})` : '');
    fs.writeFileSync(path.join(DIST, 'assets/app.js'), js.code + APP_DONE_MARK);
  } else {
    const js = await esbuild.build({
      entryPoints: [path.join(SRC, opts.entry)],
      bundle: true, format: 'iife', platform: 'browser', target: TARGET,
      // bare specifiers a page served them through an import map (e.g. "three")
      alias: opts.alias ? Object.fromEntries(Object.entries(opts.alias).map(([k, v]) => [k, path.join(SRC, v)])) : undefined,
      outfile: path.join(DIST, 'assets/app.js'),
      // identifiers stay readable by default so a reviewer can follow the shipped code;
      // a very large bundle may opt in to renaming them (see the size note in that game's README)
      minify: false, minifySyntax: true, minifyWhitespace: true, minifyIdentifiers: !!opts.minifyIdentifiers,
      legalComments: 'none', charset: 'utf8', logLevel: 'warning', supported: { 'top-level-await': false },
    });
    if (js.warnings.length) console.log('esbuild js warnings:', js.warnings.length);
    const out = path.join(DIST, 'assets/app.js');
    fs.appendFileSync(out, APP_DONE_MARK);
  }

  // 2. CSS: bundle + lower to Chrome 61, in the order given
  const css = await esbuild.build({
    entryPoints: opts.css.map((c) => path.join(SRC, c)),
    bundle: true, target: TARGET, write: false, outdir: path.join(SRC, '__css__'),
    loader: { '.woff': 'file', '.woff2': 'file', '.ttf': 'file' }, external: ['*.woff', '*.woff2', '*.ttf'], logLevel: 'warning',
  });
  let styleText = '';
  for (const c of opts.css) {
    const base = path.basename(c);
    const f = css.outputFiles.find((o) => o.path.endsWith(base));
    if (!f) throw new Error('css output missing for ' + c);
    styleText += f.text + '\n';
  }
  if (opts.cssFix) styleText = opts.cssFix(styleText);
  styleText = cssStageInsetAliases(cssSafeArea(cssMathFallbacks(styleText)));
  // grid-gap alias for every gap declaration (harmless on flex, needed by Chrome 61 grid)
  styleText = styleText.replace(/(^|[;{])\s*gap\s*:\s*([^;}]+)/g, (all, pre, v) => `${pre}grid-gap:${v};gap:${v}`);
  styleText += '\n/* ---- Chrome 61 baseline: flex-gap fallback (enabled by config.js behaviour detection) ---- */\n' + gapFallbacks(styleText) + '\n';
  styleText = cssLatePropertyFallbacks(styleText);

  /* Syntax that will **silently fail** on Chrome 61: the page throws no errors and the probe can't detect it either — the entire style rule is just dropped.
     For things the pipeline can't patch, at least say so at build time — don't let them ship silently. */
  {
    const nag = [];
    /* First compute the range of all @supports blocks: once the author has switched to @supports-based branching as advised, it should no longer warn —
       Nagging after a correct fix only teaches people to ignore the warnings. Every check below reuses this exemption. */
    const supportsRanges = [];
    for (const sm of styleText.matchAll(/@supports[^{]*\{/g)) {
      let d = 1, k = sm.index + sm[0].length;
      while (k < styleText.length && d > 0) { if (styleText[k] === '{') d++; else if (styleText[k] === '}') d--; k++; }
      supportsRanges.push([sm.index, k]);
    }
    const inSupports = (i) => supportsRanges.some(([a, b]) => i >= a && i < b);

    // 1) math inside a custom property: --x: max(...) can be stored as-is, but when var(--x) is substituted into the consumer, the whole declaration becomes invalid.
    //    Cases already branched with @supports as suggested are **no longer nagged about** — warning after a correct fix only teaches people to ignore the warnings.
    for (const m of styleText.matchAll(/(--[\w-]+)\s*:\s*([^;{}]*\b(?:min|max|clamp)\([^;{}]*)/g)) {
      if (inSupports(m.index)) continue;
      nag.push(`Custom property ${m[1]} uses min/max/clamp. Chrome 61 drops declarations that reference it. Provide a fallback and guard the enhancement with @supports.`);
    }
    // 2) aspect-ratio: not handled by the pipeline (Chrome 88+), collapses to content height
    for (const m of styleText.matchAll(/(?:^|[;{\s])aspect-ratio\s*:/g)) {
      if (inSupports(m.index)) continue;          // No longer nagged about when already branched with @supports
      nag.push('aspect-ratio requires Chrome 88+. The pipeline leaves it as written. Set a fallback height for older engines, which size the box to its content.');
      break;
    }
    // 3) Other constructs that invalidate the whole declaration/rule on Chrome 61 but that the probe can't detect
    for (const m of styleText.matchAll(/overflow-wrap\s*:\s*anywhere/g)) {
      if (inSupports(m.index)) continue;
      nag.push('overflow-wrap:anywhere requires Chrome 80+. Older engines ignore it and long words may overflow. Use word-wrap:break-word. Avoid word-break:break-all, which can split ordinary words (boards into boar/ds).');
      break;
    }
    for (const m of styleText.matchAll(/:focus-visible/g)) {
      if (inSupports(m.index)) continue;
      nag.push(':focus-visible requires Chrome 86+. Older engines drop the entire selector rule. Provide a separate :focus rule for keyboard focus.');
      break;
    }
    // 4) flex-wrap + gap: the `> * + *` bidirectional margin in the fallback layer pushes each subsequent element on the same line down one step at a time, forming a staircase.
    //    Note that you must **aggregate by selector** before deciding — display:flex+gap and flex-wrap:wrap are often spread across two separate rules.
    const bySel = new Map();
    for (const m of styleText.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const sel = m[1].trim();
      if (sel.startsWith('@') || sel.includes('no-flex-gap') || inSupports(m.index)) continue;
      const cur = bySel.get(sel) || { flex: false, gap: false, wrap: false };
      if (/display\s*:\s*(inline-)?flex/.test(m[2])) cur.flex = true;
      if (/(?:^|;)\s*gap\s*:/.test(m[2])) cur.gap = true;
      if (/flex-wrap\s*:\s*wrap/.test(m[2])) cur.wrap = true;
      bySel.set(sel, cur);
    }
    for (const [sel, v] of bySel)
      if (v.flex && v.gap && v.wrap)
        nag.push(`Selector ${sel.slice(0, 48)} combines flex-wrap:wrap and gap. The no-flex-gap fallback can stagger rows. Consider grid.`);
    const uniq = [...new Set(nag)];
    if (uniq.length) {
      console.log('CSS compatibility warnings (review each warning before release):');
      for (const n of uniq.slice(0, 12)) console.log('  - ' + n);
      if (uniq.length > 12) console.log(`  … ${uniq.length - 12} more`);
    }
  }
  fs.writeFileSync(path.join(DIST, 'assets/style.css'), styleText);

  // 3. config.js (classic script, runs before app.js)
  /* The polyfill must be a standalone file injected as the page's **first** script: prepending it to app.js is not enough —
     Third-party libraries brought in via copy have their own <script src> and execute earlier, so the globalThis inside them
     and similar references will throw a ReferenceError first on old engines, leaving the page completely blank. */
  fs.writeFileSync(path.join(DIST, 'assets/baseline.js'), BASELINE_SHIM);
  /* Whether a work actually needs WebGL is obvious at build time (from the output plus the third-party libraries brought in via copy).
     Bake the conclusion into the fallback script so there's no need to guess at runtime. */
  const needsWebGL = (() => {
    const RE = /WebGLRenderer|WebGL2RenderingContext|getContext\s*\(\s*['"`](?:webgl2?|experimental-webgl)|pixi|THREE\.|babylon/i;
    const files = [path.join(DIST, 'assets/app.js')];
    for (const [, to] of opts.copy) { if (/\.js$/i.test(to)) files.push(path.join(DIST, to)); }
    for (const f of files) {
      try { if (RE.test(fs.readFileSync(f, 'utf8'))) return true; } catch (e) { /* If it can't be read, treat it as not needed */ }
    }
    return false;
  })();
  fs.writeFileSync(path.join(DIST, 'assets/boot-guard.js'), bootGuardSource(needsWebGL));
  if (needsWebGL) console.log('boot-guard: this work requires WebGL; players see a message when WebGL is unavailable');
  fs.writeFileSync(path.join(DIST, 'assets/config.js'), configScript(opts.config.global, opts.config.values));

  // 4. static assets
  for (const [from, to] of opts.copy) {
    const dst = path.join(DIST, to);
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(path.join(SRC, from), dst);
  }

  // 5. index.html (with third-party license)
  /* The container only accepts html/css/js/images/fonts/json — `.txt` can't get into the package, so the vendor's LICENSE file
     is all silently dropped. But MIT-licensed dependencies like Three.js require "the copyright notice and permission notice to be included in all copies of the Software".
     esbuild with legalComments:'none' strips JS comments, so instead we write the license text into the
     HTML comment of index.html: `.html` is an allowed extension, comments don't affect rendering, and audits won't block it either. */
  let indexHtml = opts.html;
  {
    const tag = '<script src="./assets/baseline.js"></script>\n'
      + '<script src="./assets/boot-guard.js"></script>';
    const firstScript = indexHtml.search(/<script\b/i);
    if (firstScript >= 0) indexHtml = indexHtml.slice(0, firstScript) + tag + '\n' + indexHtml.slice(firstScript);
    else if (/<\/head>/i.test(indexHtml)) indexHtml = indexHtml.replace(/<\/head>/i, tag + '\n</head>');
    else throw new Error('Cannot inject compatibility shims: index.html needs a <script> tag or a closing </head> tag');
  }
  const licFiles = [];
  (function findLicenses(dir, depth) {
    if (depth > 2 || !fs.existsSync(dir)) return;
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.name === '.git') continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) { if (e.name !== 'node_modules') findLicenses(full, depth + 1); continue; }
      if (/^(licen[sc]e|.*-licen[sc]e|licen[sc]e-.*)(\.(txt|md))?$/i.test(e.name)) licFiles.push(full);
    }
  })(SRC, 0);
  if (licFiles.length) {
    const blocks = licFiles.map((f) => {
      const rel = path.relative(SRC, f);
      // `--` must not appear inside an HTML comment, otherwise it will close the comment prematurely
      const body = fs.readFileSync(f, 'utf8').trim().replace(/--+/g, (m) => '\u2013'.repeat(m.length));
      return `${rel}\n${'='.repeat(rel.length)}\n${body}`;
    });
    indexHtml = indexHtml.replace(/<\/body>/i,
      `</body>\n<!-- THIRD-PARTY LICENSES\n\n${blocks.join('\n\n')}\n-->`);
    console.log(`third-party licenses inlined into index.html: ${licFiles.map((f) => path.relative(SRC, f)).join(', ')}`);
  }
  fs.writeFileSync(path.join(DIST, 'index.html'), indexHtml);
  fs.writeFileSync(
    path.join(DIST, 'mini_tool.json'),
    JSON.stringify({ is_high_consumption_scene: Boolean(opts.highConsumptionScene) }) + '\n',
    'utf8'
  );

  // 6. static self-check
  const problems = selfCheck(DIST);
  const files = walk(DIST);
  const textTotal = files.filter((f) => ['.js', '.css', '.html', '.json'].includes(path.extname(f))).reduce((s, f) => s + sizeOf(f), 0);
  console.log('dist files:\n  ' + files.map((f) => path.relative(DIST, f) + ' ' + (sizeOf(f) / 1024).toFixed(1) + 'K').join('\n  '));
  console.log('text total: ' + (textTotal / 1048576).toFixed(2) + ' MiB');
  if (problems.length) { console.log('PROBLEMS:\n - ' + problems.join('\n - ')); process.exit(1); }

  // 7. zip from inside dist (index.html at the zip root)
  fs.rmSync(ZIP, { force: true });
  /* Use scripts/zip.mjs to package in-process instead of calling an external `zip`: this command doesn't exist on Windows,
     and the container requires entry names to always use forward slashes and forbids bundling __MACOSX / dot files. */
  fs.writeFileSync(ZIP, createZip(
    files
      .map((f) => path.relative(DIST, f).split(path.sep).join('/'))
      .filter((rel) => !rel.split('/').some((seg) => seg.startsWith('.') || seg === 'Thumbs.db'))
      .sort()
      .map((rel) => ({ name: rel, data: fs.readFileSync(path.join(DIST, rel)) }))
  ));
  console.log('zip: ' + ZIP + ' ' + (sizeOf(ZIP) / 1048576).toFixed(2) + ' MiB');
  return { dist: DIST, zip: ZIP };
}
