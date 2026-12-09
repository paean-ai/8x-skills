#!/usr/bin/env node
import { spawn } from 'node:child_process'
import { createZipFromDir } from './zip.mjs'
import { findEditArtifact, normalizeEditLayout } from './edit-layout.mjs'
import { readSession, sessionSummary, inspectGit, sessionHistory, submitSession } from './sessions.mjs'
import { existsSync, openSync, readSync, closeSync, readFileSync, writeFileSync, mkdirSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { getPaeanToken, resolveApiBase } from './paean-auth.mjs'
import path from 'node:path'
import readline from 'node:readline'

const CLIDE_IGNORE_FILE = '.clideignore'
const CLIDE_STATE_DIR = '.clide'
const CLIDE_STATE_FILE = 'publish.json'
const MANIFEST_FILE = 'clide.json'
const LICENSE_FILE = 'LICENSE'
const API_BASE = resolveApiBase()
const DIRECT_ZIP_UPLOAD_MAX_BYTES = Number(process.env.PAEAN_WORKSPACE_DIRECT_UPLOAD_MAX_BYTES || 25 * 1024 * 1024)
const PUBLISH_DIR_CANDIDATES = ['dist', 'build', 'out', '.output/public', 'public']
const SAFETY_PATTERNS = [
  '.clide/',
  '*.jsonl',
  '*.jsonl.gz',
  'history.bundle',
  'history.bundle.part-*',
  '.tide/',
  '.deeptide/',
  '.codex/',
  '.claude/',
  '.zero/',
  '.gemini/',
  '.cursor/',
  '.remix-sources/',
  'clide.json',
  // Local-only SDK test tooling (paean-sdk skill): never part of a site.
  'paean-mock.js',
  'mock-bridge.js',
  'test-example.mjs',
  'test.mjs',
  '*.test.mjs',
  'tests/',
  '.env',
  '.env.*',
  '*.pem',
  '*.key',
  '*.p12',
  '*.pfx',
  'id_rsa*',
  '.npmrc',
  '.aws/',
  '.gcloud/',
  'service-account*.json',
  'secrets/',
  'private/',
  'node_modules/',
  '.git/',
  '.next/cache/',
  'dist/*.map',
  '.vscode/',
  '.idea/',
  'coverage/',
  '*.log',
  '.DS_Store',
  'Thumbs.db',
  '*.tmp',
]

// Only checks that a value was actually supplied. The subdomain's format, the
// minimum length, and the reserved-name list all live in zero-api
// (publish.service.ts `validateHandle`) and are enforced there for every
// publish surface. Re-implementing them here would silently drift and start
// rejecting handles the server would happily accept, so we send the string as
// typed and let the 400 come back — explainHandleFailure surfaces its reason.
function requireHandleValue(raw) {
  const handle = String(raw || '').trim()
  if (!handle) throw new Error('--handle needs a value, e.g. --handle neon-drift-racer')
  return handle
}

function usage() {
  return [
    'Usage: publish-helper.mjs [--dry-run] [--yes] [--hosting-only] [--allow-secrets]',
    '                          [--allow-static-only] [--dir <publish-dir>] [--update <square-hash>]',
    '                          [--desktop-only | --mobile-compatible]',
    '                          [--title <title>] [--summary <text>] [--category <category>] [--tag <tag>]',
    '                          [--handle <subdomain>]',
    '                          [--session-jsonl <file.jsonl[.gz]> | --no-session] [--no-git]',
    '                          [--wish <hashKey|url> [--wish-note <text>] | --no-wish]',
    '                          [--price <credits> | --free] [--standalone allow|demo|shell]',
    '                          [--product <sku>=<title>:<credits>]...',
    '       publish-helper.mjs --delete [--handle <owned-handle>]',
    '',
    'Publishes a static frontend directory with top-level index.html to *.clide.app.',
    'Default mode also creates a Paean workspace and public Apps Square listing.',
    'After Square publish, privately backs up and links --session-jsonl, PAEAN_SESSION_JSONL,',
    '  or project .clide/creation-session.jsonl (in that order). Missing records are reported pending.',
    '--no-session explicitly skips creation-session backup/linking. No platform sharing is enabled.',
    '--hosting-only uploads directly to Clide hosting without creating a workspace or Square listing.',
    '--update requires the saved Square app and its owned workspace. It keeps the current handle and gallery visibility.',
    '--dry-run validates and prints the publish directory, archive summary, and safety scan without API calls or local state writes.',
    '--yes skips the interactive public-site confirmation.',
    '--allow-secrets bypasses the high-confidence secret scanner.',
    '--allow-static-only acknowledges that detected Worker/server bindings will not be deployed.',
    '--handle picks the *.clide.app subdomain; the server validates it (roughly 9-32 chars,',
    '  lowercase a-z 0-9 and dashes, some names reserved) and is the authority.',
    '  Claiming a subdomain requires a paid Paean subscription and costs more credits than an',
    '  auto-assigned one. Omit it to keep the app\'s current subdomain, or to get a random one',
    '  on first publish. Free accounts must omit it.',
    '--price <credits> lists the app as PAID (Square mode only): players watch the demo for free',
    '  and pay this once, in credits (server limits apply, 10..100000), to enter the full app.',
    '  --free resets a paid listing to free. Omit both to keep what clide.json `access` declares.',
    '--standalone allow|demo|shell decides what a bare https://<handle>.clide.app/ visit (no Paean',
    '  host) does: allow = full app, demo = stay in demo and offer the 8x.gg shell, shell = redirect',
    '  to https://<handle>.8x.gg/. Default: allow for free apps, demo for paid ones.',
    '--product <sku>=<title>:<credits> (repeatable) declares a durable in-app product (DLC-style);',
    '  the platform records ownership per player. sku: lowercase slug ≤64 chars, not "app".',
    '--delete removes an owned deployment. For saved Square projects it first unlists the',
    '  Square app, then deletes the Clide site; for hosting-only projects it deletes only the site.',
  ].join('\n')
}

function parseWishHashKeyArg(raw) {
  const trimmed = String(raw || '').trim()
  if (!trimmed) throw new Error('--wish needs a wish hashKey or URL')
  if (/^https?:\/\//i.test(trimmed)) {
    const u = new URL(trimmed)
    const parts = u.pathname.split('/').filter(Boolean)
    const idx = parts.lastIndexOf('wishes')
    if (idx >= 0 && parts[idx + 1]) return decodeURIComponent(parts[idx + 1])
    throw new Error('Could not parse wish hashKey from URL: ' + trimmed)
  }
  return trimmed
}

function parseArgs(argv) {
  const out = { delete: false, dryRun: false, hostingOnly: false, allowSecrets: false, allowStaticOnly: false, yes: false, help: false, dir: undefined, handle: undefined, title: undefined, summary: undefined, category: undefined, license: undefined, tags: [], price: undefined, free: false, standalone: undefined, products: [], wish: undefined, wishNote: undefined, noWish: false }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--help' || arg === '-h') out.help = true
    else if (arg === '--dry-run') out.dryRun = true
    else if (arg === '--hosting-only' || arg === '--no-square') out.hostingOnly = true
    else if (arg === '--update') {
      if (!argv[i + 1] || argv[i + 1].startsWith('--') || ['-h', '-y'].includes(argv[i + 1])) {
        throw new Error('--update needs a Square app hashKey (use --update=<hash> for a hash resembling a flag).')
      }
      out.update = argv[++i]
    }
    else if (arg.startsWith('--update=')) out.update = arg.slice('--update='.length)
    else if (arg === '--allow-secrets') out.allowSecrets = true
    else if (arg === '--allow-static-only') out.allowStaticOnly = true
    else if (arg === '--yes' || arg === '-y') out.yes = true
    else if (arg === '--no-git') out.noGit = true
    else if (arg === '--no-session') out.noSession = true
    else if (arg === '--session-jsonl') out.sessionJsonl = argv[++i] ?? ''
    else if (arg.startsWith('--session-jsonl=')) out.sessionJsonl = arg.slice('--session-jsonl='.length)
    else if (arg === '--wish') out.wish = parseWishHashKeyArg(argv[++i] ?? '')
    else if (arg.startsWith('--wish=')) out.wish = parseWishHashKeyArg(arg.slice('--wish='.length))
    else if (arg === '--wish-note') out.wishNote = argv[++i] ?? ''
    else if (arg.startsWith('--wish-note=')) out.wishNote = arg.slice('--wish-note='.length)
    else if (arg === '--no-wish') out.noWish = true
    else if (arg === '--delete' || arg === '--unpublish') out.delete = true
    else if (arg === '--dir') out.dir = argv[++i]
    else if (arg.startsWith('--dir=')) out.dir = arg.slice('--dir='.length)
    else if (arg === '--title') out.title = argv[++i]
    else if (arg.startsWith('--title=')) out.title = arg.slice('--title='.length)
    else if (arg === '--summary') out.summary = argv[++i]
    else if (arg.startsWith('--summary=')) out.summary = arg.slice('--summary='.length)
    else if (arg === '--desktop-only') out.desktopOnly = true
    else if (arg === '--mobile-compatible') out.desktopOnly = false
    else if (arg === '--category') out.category = argv[++i]
    else if (arg.startsWith('--category=')) out.category = arg.slice('--category='.length)
    else if (arg === '--license') out.license = argv[++i]
    else if (arg.startsWith('--license=')) out.license = arg.slice('--license='.length)
    else if (arg === '--tag') {
      const tag = argv[++i]
      if (tag) out.tags.push(tag)
    } else if (arg.startsWith('--tag=')) out.tags.push(arg.slice('--tag='.length))
    else if (arg === '--price') out.price = argv[++i] ?? ''
    else if (arg.startsWith('--price=')) out.price = arg.slice('--price='.length)
    else if (arg === '--free') out.free = true
    else if (arg === '--standalone') out.standalone = argv[++i] ?? ''
    else if (arg.startsWith('--standalone=')) out.standalone = arg.slice('--standalone='.length)
    else if (arg === '--product') out.products.push(argv[++i] ?? '')
    else if (arg.startsWith('--product=')) out.products.push(arg.slice('--product='.length))
    // `?? ''` (not undefined) so a bare trailing `--handle` is a hard error in
    // normalizeHandle rather than silently publishing under a random subdomain.
    else if (arg === '--handle') out.handle = argv[++i] ?? ''
    else if (arg.startsWith('--handle=')) out.handle = arg.slice('--handle='.length)
    else if (out.delete && !out.handle && !arg.startsWith('-')) out.handle = arg
    else throw new Error('Unknown /publish argument: ' + arg)
  }
  // On publish, --handle picks the *.clide.app subdomain (subscriber-only,
  // enforced server-side). On --delete it names the owned handle to remove, and
  // is passed through verbatim so older non-conforming handles stay deletable.
  if (!out.delete && out.handle !== undefined) out.handle = requireHandleValue(out.handle)
  if (out.update !== undefined && !/^[A-Za-z0-9_-]{1,128}$/.test(out.update)) throw new Error('--update needs a Square app hashKey.')
  if (out.update && out.delete) throw new Error('--update cannot be combined with --delete.')
  if (out.sessionJsonl !== undefined && (!out.sessionJsonl || out.sessionJsonl.startsWith('--'))) throw new Error('--session-jsonl needs a JSONL file path.')
  if (out.noSession && out.sessionJsonl !== undefined) throw new Error('--session-jsonl and --no-session are mutually exclusive.')
  if (out.noWish && (out.wish !== undefined || out.wishNote !== undefined)) throw new Error('--wish / --wish-note and --no-wish are mutually exclusive.')
  if (out.hostingOnly && (out.wish !== undefined || out.wishNote !== undefined || out.noWish)) {
    throw new Error('Wish linkage requires an Apps Square listing and cannot be combined with --hosting-only.')
  }
  if (out.delete && (out.noGit || out.noSession || out.sessionJsonl !== undefined)) throw new Error('session options are only valid when publishing.')
  if (out.delete && out.dir) throw new Error('--dir is only valid when publishing, not deleting.')
  if (out.delete && out.dryRun) throw new Error('--dry-run is only valid when publishing, not deleting.')
  if (out.delete && out.hostingOnly) throw new Error('--hosting-only is only valid when publishing, not deleting.')
  if (out.delete && out.allowSecrets) throw new Error('--allow-secrets is only valid when publishing, not deleting.')
  if (out.delete && out.allowStaticOnly) throw new Error('--allow-static-only is only valid when publishing, not deleting.')
  if (out.delete && out.yes) throw new Error('--yes is only valid when publishing, not deleting.')
  if (out.delete && (out.title || out.summary || out.category || out.desktopOnly !== undefined || out.license || out.tags.length > 0)) throw new Error('metadata options are only valid when publishing, not deleting.')
  if (out.hostingOnly && out.desktopOnly !== undefined) throw new Error('device distribution options need a Square listing; they are not valid with --hosting-only.')
  const declaresAccess = out.price !== undefined || out.free || out.standalone !== undefined || out.products.length > 0
  if (out.delete && declaresAccess) throw new Error('access options (--price/--free/--standalone/--product) are only valid when publishing, not deleting.')
  if (out.hostingOnly && declaresAccess) throw new Error('access options (--price/--free/--standalone/--product) need a Square listing; they are not valid with --hosting-only.')
  if (out.price !== undefined && out.free) throw new Error('--price and --free are mutually exclusive.')
  if (out.price !== undefined) {
    const n = Number(String(out.price).trim())
    if (!Number.isInteger(n) || n < 1) throw new Error('--price must be a whole number of credits (e.g. --price 100).')
    out.price = n
  }
  if (out.standalone !== undefined && !['allow', 'demo', 'shell'].includes(String(out.standalone).trim())) {
    throw new Error("--standalone must be one of: allow, demo, shell.")
  }
  if (out.standalone !== undefined) out.standalone = String(out.standalone).trim()
  out.products = out.products.map(parseProductFlag)
  return out
}

// `<sku>=<title>:<credits>` → { sku, title, amount, currency }. The title may
// itself contain ':' — the price is whatever follows the LAST colon.
function parseProductFlag(raw) {
  const text = String(raw || '').trim()
  const eq = text.indexOf('=')
  const colon = text.lastIndexOf(':')
  if (eq <= 0 || colon <= eq + 1 || colon === text.length - 1) {
    throw new Error('--product expects <sku>=<title>:<credits>, e.g. --product season_pass="Season Pass":50 (got: ' + text + ')')
  }
  const sku = text.slice(0, eq).trim().toLowerCase()
  const title = text.slice(eq + 1, colon).trim().replace(/^"(.*)"$/, '$1')
  const amount = Number(text.slice(colon + 1).trim())
  if (!/^[a-z0-9][a-z0-9_.-]{0,63}$/.test(sku)) throw new Error('--product sku must be a lowercase slug of at most 64 characters (got: ' + sku + ')')
  if (sku === 'app') throw new Error('--product sku "app" is reserved for the app itself; use --price for that.')
  if (!title) throw new Error('--product ' + sku + ' needs a title.')
  if (!Number.isInteger(amount) || amount < 1) throw new Error('--product ' + sku + ' needs a whole-number credits price after the last colon.')
  return { sku, title, amount, currency: 'credits' }
}

function normalizePattern(pattern) {
  let out = String(pattern || '').trim()
  while (out.endsWith('/')) out = out.slice(0, -1)
  return out
}

function parseIgnore(text) {
  const patterns = []
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.trim()
    if (!line || line.startsWith('#')) continue
    const p = normalizePattern(line)
    if (p) patterns.push(p)
  }
  return patterns
}

function readClideIgnore(projectRoot) {
  const file = path.join(projectRoot, CLIDE_IGNORE_FILE)
  if (!existsSync(file)) return null
  return readFileSync(file, 'utf8')
}

function clideIgnoreTextWithSafety(existingText) {
  let text = existingText == null
    ? [
        '# .clideignore - files and folders excluded from Clide publish.',
        '# Gitignore-style: one pattern per line, # for comments.',
        '# The .clideignore file itself is never published.',
        '',
      ].join('\n')
    : existingText
  const current = new Set(parseIgnore(text).map(normalizePattern))
  const missing = SAFETY_PATTERNS.filter(p => !current.has(normalizePattern(p)))
  if (missing.length === 0) return { text, changed: false }
  if (text.length > 0 && !text.endsWith('\n')) text += '\n'
  if (!text.includes('# Added by Clide publish safety defaults')) {
    if (!text.endsWith('\n\n')) text += '\n'
    text += '# Added by Clide publish safety defaults\n'
  }
  for (const p of missing) text += p + '\n'
  return { text, changed: true }
}

function getClideIgnorePatterns(projectRoot, write) {
  const existingText = readClideIgnore(projectRoot)
  const result = clideIgnoreTextWithSafety(existingText)
  if (write && result.changed) {
    writeFileSync(path.join(projectRoot, CLIDE_IGNORE_FILE), result.text, 'utf8')
  }
  return parseIgnore(result.text)
}

function wildcardRegex(pattern) {
  let out = ''
  for (const ch of pattern) {
    if (ch === '*') out += '[^/]*'
    else if ('\\^$+?.()|{}[]'.includes(ch)) out += '\\' + ch
    else out += ch
  }
  return new RegExp('^' + out + '$')
}

function patternMatches(pattern, rel) {
  const p = normalizePattern(pattern).replace(/^\/+/, '')
  const r = rel.replace(/\\/g, '/').replace(/^\/+/, '')
  if (!p || !r) return false
  const re = wildcardRegex(p)
  if (p.includes('/')) {
    return re.test(r) || r.startsWith(p + '/') || wildcardRegex(p + '/*').test(r)
  }
  const parts = r.split('/')
  return parts.some(part => re.test(part)) || r === p || r.startsWith(p + '/')
}

function isIgnored(relProject, relPublish, patterns) {
  if (relPublish === CLIDE_IGNORE_FILE) return true
  if (relProject === CLIDE_IGNORE_FILE) return true
  if (relProject === CLIDE_STATE_DIR || relProject.startsWith(CLIDE_STATE_DIR + '/')) return true
  for (const pattern of patterns) {
    if (patternMatches(pattern, relProject) || patternMatches(pattern, relPublish)) return true
  }
  return false
}

function hasSiteEntry(dir, indexFile) {
  const entry = path.join(dir, indexFile)
  return existsSync(entry) && statSync(entry).isFile()
}

function packageManager(projectRoot) {
  if (existsSync(path.join(projectRoot, 'bun.lockb')) || existsSync(path.join(projectRoot, 'bun.lock'))) return ['bun', ['run', 'build']]
  if (existsSync(path.join(projectRoot, 'pnpm-lock.yaml'))) return ['pnpm', ['run', 'build']]
  if (existsSync(path.join(projectRoot, 'yarn.lock'))) return ['yarn', ['build']]
  return ['npm', ['run', 'build']]
}

function readPackageJson(projectRoot) {
  const pkgFile = path.join(projectRoot, 'package.json')
  if (!existsSync(pkgFile)) return null
  try {
    return JSON.parse(readFileSync(pkgFile, 'utf8'))
  } catch {
    return null
  }
}

function hasBuildScript(projectRoot) {
  const pkg = readPackageJson(projectRoot)
  return !!(pkg && pkg.scripts && pkg.scripts.build)
}

async function run(command, args, opts = {}) {
  return await new Promise((resolve, reject) => {
    // npm/pnpm/yarn are `.cmd` shims on Windows, and Node's spawn only finds
    // those through a shell. The arguments here are fixed literals, so there is
    // nothing to quote; cwd is passed out-of-band either way.
    const child = spawn(command, args, {
      cwd: opts.cwd,
      shell: process.platform === 'win32',
      stdio: opts.input == null ? 'inherit' : ['pipe', 'pipe', 'pipe'],
    })
    let stdout = ''
    let stderr = ''
    if (opts.input != null) {
      child.stdout.on('data', chunk => { stdout += chunk.toString() })
      child.stderr.on('data', chunk => { stderr += chunk.toString() })
      child.stdin.end(opts.input)
    }
    child.on('error', reject)
    child.on('close', code => {
      if (code === 0) resolve({ stdout, stderr })
      else reject(new Error(command + ' exited with code ' + code + (stderr ? ': ' + stderr.trim() : '')))
    })
  })
}

function detectPublishDir(projectRoot, explicitDir, indexFile) {
  if (explicitDir) {
    const dir = path.resolve(projectRoot, explicitDir)
    if (!existsSync(dir) || !statSync(dir).isDirectory()) throw new Error('Publish directory does not exist: ' + explicitDir)
    if (!hasSiteEntry(dir, indexFile)) throw new Error('Publish directory must contain ' + indexFile + ': ' + explicitDir)
    return dir
  }

  for (const candidate of PUBLISH_DIR_CANDIDATES) {
    const dir = path.join(projectRoot, candidate)
    if (existsSync(dir) && statSync(dir).isDirectory() && hasSiteEntry(dir, indexFile)) return dir
  }
  if (hasSiteEntry(projectRoot, indexFile)) return projectRoot
  return null
}

function detectServerRuntime(projectRoot) {
  const configNames = ['wrangler.jsonc', 'wrangler.json', 'wrangler.toml']
  const featurePatterns = [
    ['Worker entrypoint', /(?:\"main\"\s*:|^\s*main\s*=)/m],
    ['D1 binding', /(?:\"d1_databases\"\s*:|^\s*\[\[d1_databases\]\])/m],
    ['R2 binding', /(?:\"r2_buckets\"\s*:|^\s*\[\[r2_buckets\]\])/m],
    ['KV binding', /(?:\"kv_namespaces\"\s*:|^\s*\[\[kv_namespaces\]\])/m],
    ['Durable Object binding', /(?:\"durable_objects\"\s*:|^\s*\[durable_objects\])/m],
    ['Service binding', /(?:\"services\"\s*:|^\s*\[\[services\]\])/m],
  ]
  for (const name of configNames) {
    const file = path.join(projectRoot, name)
    if (!existsSync(file)) continue
    let source = ''
    try { source = readFileSync(file, 'utf8') } catch {}
    const features = featurePatterns.filter(([, pattern]) => pattern.test(source)).map(([label]) => label)
    if (features.length > 0) return { configFile: name, features }
  }
  return null
}

function runtimeCompatibility(runtime, allowStaticOnly) {
  if (!runtime) return { status: 'static-compatible', detected: null }
  return {
    status: allowStaticOnly ? 'static-only-acknowledged' : 'blocked',
    detected: runtime,
    reason: 'Clide static hosting uploads browser assets only; it does not deploy Worker code or provision D1/R2/KV/Durable Object/service bindings.',
    requiredFlag: allowStaticOnly ? null : '--allow-static-only',
  }
}

async function resolvePublishDir(projectRoot, explicitDir, indexFile = 'index.html') {
  let dir = detectPublishDir(projectRoot, explicitDir, indexFile)
  if (dir) return dir
  if (!explicitDir && hasBuildScript(projectRoot)) {
    const [cmd, args] = packageManager(projectRoot)
    console.log('No publishable output found. Running ' + cmd + ' ' + args.join(' ') + '...')
    await run(cmd, args, { cwd: projectRoot })
    dir = detectPublishDir(projectRoot, undefined, indexFile)
    if (dir) return dir
  }
  throw new Error('No publishable static directory found. Expected top-level index.html in dist, build, out, .output/public, public, or project root. For built apps, publish the built output directory, not source.')
}

function relativeUnix(from, to) {
  return path.relative(from, to).split(path.sep).join('/')
}

function isPrivateGitBundle(file, name, stat) {
  if (/^history\.bundle(?:\.part-\d+)?$/i.test(name)) return true
  if (!stat.isFile() || !/\.bundle$/i.test(name)) return false
  const fd = openSync(file, 'r')
  try {
    const header = Buffer.alloc(16)
    return readSync(fd, header, 0, header.length, 0) === header.length && /^# v[23] git bundle\n/.test(header.toString('latin1'))
  } finally { closeSync(fd) }
}

function collectFiles(projectRoot, publishDir, patterns) {
  const files = []
  function walk(dir) {
    for (const entry of readdirSync(dir)) {
      const full = path.join(dir, entry)
      const st = statSync(full)
      const relPublish = relativeUnix(publishDir, full)
      const relProject = relativeUnix(projectRoot, full)
      // Transcripts never belong in a public site or its downloadable ZIP,
      // including with --allow-secrets or a user-supplied .clideignore.
      if (isPrivateGitBundle(full, entry, st) || /\.jsonl(?:\.gz)?$/i.test(relPublish) || relPublish.split('/').some(p => /^\.(?:git|clide|tide|deeptide|codex|claude|zero|gemini|cursor)$/i.test(p))) continue
      if (relPublish.includes('\n')) throw new Error('Cannot publish files with newline in path: ' + relPublish)
      if (isIgnored(relProject, relPublish, patterns)) continue
      if (st.isDirectory()) walk(full)
      else if (st.isFile()) files.push(relPublish)
    }
  }
  walk(publishDir)
  files.sort()
  return files
}

const SECRET_PATTERNS = [
  ['private key', /-----BEGIN (?:RSA |DSA |EC |OPENSSH |PGP )?PRIVATE KEY-----/],
  ['AWS access key', /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/],
  ['AWS secret access key assignment', /\bAWS_SECRET_ACCESS_KEY\s*=\s*['"]?[A-Za-z0-9/+=]{32,}/],
  ['GitHub token', /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9_]{36,}\b/],
  ['npm token', /\bnpm_[A-Za-z0-9]{30,}\b/],
  ['Slack token', /\bxox[baprs]-[A-Za-z0-9-]{20,}\b/],
  ['OpenAI-style API key', /\bsk-(?:proj-|svcacct-|admin-)?[A-Za-z0-9_-]{32,}\b/],
]

const TEXT_FILE_RE = /\.(html?|css|js|mjs|cjs|json|xml|txt|md|svg|map|webmanifest|wasm\.map)$/i
const MAX_SECRET_SCAN_BYTES = 1024 * 1024

function scanSecrets(publishDir, files) {
  const findings = []
  for (const rel of files) {
    const full = path.join(publishDir, rel)
    const st = statSync(full)
    if (st.size > MAX_SECRET_SCAN_BYTES) continue
    if (!TEXT_FILE_RE.test(rel) && !['index.html', 'robots.txt'].includes(rel)) continue
    let text
    try {
      text = readFileSync(full, 'utf8')
    } catch {
      continue
    }
    for (const [name, pattern] of SECRET_PATTERNS) {
      if (pattern.test(text)) {
        findings.push({ file: rel, kind: name })
        break
      }
    }
  }
  return findings
}

function readJpegDimensions(file) {
  let buf
  try {
    buf = readFileSync(file)
  } catch {
    return null
  }
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null
  let offset = 2
  while (offset + 9 < buf.length) {
    if (buf[offset] !== 0xff) {
      offset += 1
      continue
    }
    const marker = buf[offset + 1]
    offset += 2
    if (marker === 0xd8 || marker === 0xd9) continue
    if (offset + 2 > buf.length) return null
    const length = buf.readUInt16BE(offset)
    if (length < 2 || offset + length > buf.length) return null
    if (
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf)
    ) {
      if (length < 7) return null
      return {
        width: buf.readUInt16BE(offset + 5),
        height: buf.readUInt16BE(offset + 3),
      }
    }
    offset += length
  }
  return null
}

function assetWarnings(publishDir, files, squareListing = true) {
  const warnings = []
  if (!files.includes('favicon.svg')) {
    warnings.push('Missing top-level favicon.svg. Publishing is allowed, but generate one before listing if possible.')
  }
  if (!squareListing) return warnings
  if (!files.includes('banner.jpg')) {
    warnings.push('Missing top-level banner.jpg. Publishing is allowed, but Paean game templates expect an 800x400 banner.jpg.')
  } else {
    const dims = readJpegDimensions(path.join(publishDir, 'banner.jpg'))
    if (!dims) {
      warnings.push('Could not verify banner.jpg dimensions. Expected 800x400.')
    } else if (dims.width !== 800 || dims.height !== 400) {
      warnings.push('banner.jpg is ' + dims.width + 'x' + dims.height + '; expected 800x400.')
    }
  }
  if (!files.includes('icon.jpg')) {
    warnings.push('Missing top-level icon.jpg. Publishing is allowed, but Square listings expect a 512x512 icon.jpg for square tiles (library, shortcuts, native grids).')
  } else {
    const dims = readJpegDimensions(path.join(publishDir, 'icon.jpg'))
    if (!dims) {
      warnings.push('Could not verify icon.jpg dimensions. Expected 512x512.')
    } else if (dims.width !== 512 || dims.height !== 512) {
      warnings.push('icon.jpg is ' + dims.width + 'x' + dims.height + '; expected 512x512.')
    }
  }
  return warnings
}

function archiveSummary(publishDir, files) {
  let totalBytes = 0
  const largest = []
  const extensions = new Map()
  for (const rel of files) {
    const st = statSync(path.join(publishDir, rel))
    totalBytes += st.size
    largest.push({ file: rel, bytes: st.size })
    const ext = path.extname(rel).toLowerCase() || '(none)'
    extensions.set(ext, (extensions.get(ext) || 0) + 1)
  }
  largest.sort((a, b) => b.bytes - a.bytes)
  return {
    fileCount: files.length,
    totalBytes,
    largestFiles: largest.slice(0, 10),
    extensions: Object.fromEntries([...extensions.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))),
    sampleFiles: files.slice(0, 30),
  }
}

// Built in-process rather than through the `zip` binary: Windows has no `zip`,
// and the archive never needs to touch the disk on the way to the upload.
async function zipFiles(publishDir, files) {
  const data = createZipFromDir(publishDir, files)
  return { data, cleanup: () => {} }
}

function loadState(projectRoot) {
  const file = path.join(projectRoot, CLIDE_STATE_DIR, CLIDE_STATE_FILE)
  if (!existsSync(file)) return {}
  try {
    const state = JSON.parse(readFileSync(file, 'utf8'))
    if (!state || typeof state !== 'object' || Array.isArray(state)) throw new Error()
    return state
  } catch {
    throw new Error('Cannot read ' + file + '. Restore the saved binding before publishing.')
  }
}

function writeState(projectRoot, state) {
  const dir = path.join(projectRoot, CLIDE_STATE_DIR)
  mkdirSync(dir, { recursive: true })
  const file = path.join(dir, CLIDE_STATE_FILE)
  const temp = file + '.' + randomUUID() + '.tmp'
  try {
    writeFileSync(temp, JSON.stringify(state, null, 2) + '\n', { flag: 'wx', mode: 0o600 })
    renameSync(temp, file)
  } finally {
    rmSync(temp, { force: true })
  }
}

function saveState(projectRoot, input) {
  const state = {
    mode: input.mode,
    handle: input.handle,
    workspaceHashKey: input.workspaceHashKey,
    workspaceOrigin: input.workspaceOrigin,
    editLayout: input.editLayout,
    editArtifactId: input.editArtifactId,
    editMetadata: input.editMetadata,
    squareAppHashKey: input.squareAppHashKey,
    url: input.url,
    shareUrl: input.shareUrl,
    playUrl: input.playUrl || input.url,
    archiveUrl: input.archiveUrl,
    publishedAt: new Date().toISOString(),
    publishDir: relativeUnix(projectRoot, input.publishDir) || '.',
    fileCount: input.fileCount,
    totalBytes: input.totalBytes,
    title: input.title,
    category: input.category,
    desktopOnly: input.desktopOnly,
    remix: input.remix,
    access: input.access,
    creationSession: input.creationSession,
  }
  writeState(projectRoot, state)
  return state
}

function saveSessionResult(projectRoot, creationSession) {
  const publishedState = loadState(projectRoot)
  publishedState.creationSession = creationSession
  writeState(projectRoot, publishedState)
}

function markStateUnpublished(projectRoot, { handle, squareAppHashKey, siteDeleted }) {
  const file = path.join(projectRoot, CLIDE_STATE_DIR, CLIDE_STATE_FILE)
  if (!existsSync(file)) return
  const state = loadState(projectRoot)
  if (!state || typeof state !== 'object') return
  const now = new Date().toISOString()
  if (squareAppHashKey && state.squareAppHashKey === squareAppHashKey) {
    state.status = 'unlisted'
    state.squareUnlistedAt = now
  }
  if (siteDeleted && handle && (state.handle === handle || state.lastDeletedHandle === handle)) {
    state.deletedAt = now
    state.siteDeletedAt = now
    state.lastDeletedHandle = handle
    if (typeof state.url === 'string' && state.url) state.lastDeletedUrl = state.url
    delete state.handle
    delete state.url
    delete state.shareUrl
    delete state.playUrl
    delete state.archiveUrl
  }
  writeState(projectRoot, state)
}

function readManifest(projectRoot) {
  const file = path.join(projectRoot, MANIFEST_FILE)
  if (!existsSync(file)) return null
  try {
    const data = JSON.parse(readFileSync(file, 'utf8'))
    return data && typeof data === 'object' ? data : null
  } catch {
    return null
  }
}

const BOILERPLATE_TITLE_RE = /^(document|untitled|index|home|page|app|vite\s*\+?\s*\w*|react\s*app|my\s*app)$/i

function extractHtmlTitle(html) {
  const m = String(html || '').match(/<title[^>]*>([\s\S]*?)<\/title>/i)
  if (!m) return ''
  const title = m[1].replace(/\s+/g, ' ').trim()
  if (!title || BOILERPLATE_TITLE_RE.test(title)) return ''
  return title
}

function titleFromIndexHtml(publishDir) {
  try {
    return extractHtmlTitle(readFileSync(path.join(publishDir, 'index.html'), 'utf8'))
  } catch {
    return ''
  }
}

// Prefer a meaningful, human-chosen name over the directory name. The model is
// also told (in the skill prompt) to pass --title derived from theme/gameplay;
// "directory-name" as the source is a signal the title should be improved.
function resolveTitle(projectRoot, publishDir, args) {
  if (args.title && args.title.trim()) return { title: args.title.trim(), source: 'flag' }
  const manifest = readManifest(projectRoot)
  if (manifest && typeof manifest.title === 'string' && manifest.title.trim()) return { title: manifest.title.trim(), source: MANIFEST_FILE }
  const pkg = readPackageJson(projectRoot)
  if (pkg && typeof pkg.name === 'string' && pkg.name.trim()) return { title: pkg.name.trim().replace(/^@[^/]+\//, ''), source: 'package.json' }
  const htmlTitle = titleFromIndexHtml(publishDir)
  if (htmlTitle) return { title: htmlTitle, source: 'index.html' }
  return { title: path.basename(projectRoot), source: 'directory-name' }
}

function resolveSummary(projectRoot, args) {
  if (args.summary !== undefined) return String(args.summary)
  const manifest = readManifest(projectRoot)
  if (manifest && typeof manifest.summary === 'string') return manifest.summary
  const pkg = readPackageJson(projectRoot)
  return typeof (pkg && pkg.description) === 'string' ? pkg.description : ''
}

function resolveDeviceDistribution(projectRoot, args) {
  const manifest = readManifest(projectRoot) || {}
  const desktopOnly = args.desktopOnly ?? manifest.desktopOnly
  if (desktopOnly !== undefined && typeof desktopOnly !== 'boolean') throw new Error('desktopOnly must be a boolean')
  return { desktopOnly }
}

function resolveCategory(projectRoot, args) {
  if (args.category && args.category.trim()) return args.category.trim()
  const manifest = readManifest(projectRoot)
  if (manifest && typeof manifest.category === 'string' && manifest.category.trim()) return manifest.category.trim()
  return 'custom'
}

function resolveTags(projectRoot, args) {
  const fromArgs = normalizedTags(args.tags)
  if (fromArgs.length) return fromArgs
  const manifest = readManifest(projectRoot)
  if (manifest && Array.isArray(manifest.tags)) return normalizedTags(manifest.tags)
  return []
}

function resolveLicense(projectRoot, args) {
  if (args.license && args.license.trim()) return args.license.trim()
  const manifest = readManifest(projectRoot)
  if (manifest && typeof manifest.license === 'string' && manifest.license.trim()) return manifest.license.trim()
  return 'MIT'
}

// The clide.json `access` block: how the app is sold. Flags override the
// manifest; with neither, `null` means "keep whatever the listing has" (the
// server treats an omitted `access` as no change, and a first publish as free).
function resolveAccess(projectRoot, args, currentAccess) {
  const manifest = readManifest(projectRoot)
  const source = currentAccess === undefined ? manifest?.access : currentAccess
  const fromManifest = source && typeof source === 'object' ? source : null
  const flagged = args.price !== undefined || args.free || args.standalone !== undefined || args.products.length > 0
  if (!flagged) return fromManifest ? normalizeAccess(fromManifest) : null
  const base = fromManifest ? normalizeAccess(fromManifest) : { model: 'free', price: null, standalone: undefined, products: [] }
  const model = args.free ? 'free' : args.price !== undefined ? 'paid' : base.model
  const price = model === 'paid'
    ? { amount: args.price !== undefined ? args.price : (base.price && base.price.amount), currency: 'credits' }
    : null
  if (model === 'paid' && !(price.amount >= 1)) throw new Error('A paid app needs a price: pass --price <credits>.')
  const standalone = args.standalone !== undefined ? args.standalone : base.standalone
  const products = args.products.length ? args.products : base.products
  const out = { model }
  if (price) out.price = price
  if (standalone) out.standalone = standalone
  if (products && products.length) out.products = products
  return out
}

function normalizeAccess(raw) {
  const model = raw.model === 'paid' ? 'paid' : 'free'
  let price = null
  if (model === 'paid') {
    const p = raw.price
    const amount = typeof p === 'number' ? p : p && typeof p === 'object' ? Number(p.amount) : Number(p)
    price = { amount: Number.isFinite(amount) ? amount : NaN, currency: 'credits' }
  }
  const standalone = ['allow', 'demo', 'shell'].includes(raw.standalone) ? raw.standalone : undefined
  const products = Array.isArray(raw.products)
    ? raw.products.filter(x => x && typeof x === 'object' && typeof x.sku === 'string').map(x => ({
        sku: String(x.sku).trim().toLowerCase(), title: String(x.title || x.sku), amount: Number(x.amount), currency: 'credits',
      }))
    : []
  return { model, price, standalone, products }
}

function resolveWish(projectRoot, args) {
  if (args.hostingOnly) return null
  if (args.noWish) return { action: 'detach', hashKey: null, note: null }
  const manifest = readManifest(projectRoot)
  const rawWish = manifest && manifest.wish
  const manifestHashKey = typeof rawWish === 'string'
    ? parseWishHashKeyArg(rawWish)
    : rawWish && typeof rawWish === 'object' && typeof rawWish.hashKey === 'string' && rawWish.hashKey.trim()
      ? parseWishHashKeyArg(rawWish.hashKey)
      : undefined
  const manifestTitle = rawWish && typeof rawWish === 'object' && typeof rawWish.title === 'string'
    ? rawWish.title.trim()
    : undefined
  const manifestNote = rawWish && typeof rawWish === 'object' && typeof rawWish.note === 'string'
    ? rawWish.note.trim()
    : undefined

  const hashKey = args.wish || manifestHashKey
  const note = args.wishNote !== undefined ? args.wishNote.trim() : manifestNote
  if (note && !hashKey) {
    throw new Error('--wish-note requires --wish <hashKey> or clide.json.wish.hashKey.')
  }
  if (!hashKey) return null
  return {
    action: 'attach',
    hashKey,
    ...(manifestTitle ? { title: manifestTitle } : {}),
    ...(note ? { note } : {}),
  }
}

// Resolve the remix lineage recorded by /remix into the shape the API consumes
// (remixOfHashKey = primary parent) plus the full graph for forward-compat.
function resolveRemix(projectRoot) {
  const manifest = readManifest(projectRoot)
  if (!manifest || !manifest.remix || typeof manifest.remix !== 'object') return null
  const r = manifest.remix
  const parents = Array.isArray(r.parents)
    ? r.parents.filter(p => p && typeof p.hashKey === 'string' && p.hashKey)
    : []
  const parent = (typeof r.parent === 'string' && r.parent) || (parents[0] && parents[0].hashKey) || undefined
  if (!parent && parents.length === 0) return null
  return { parent, parents, info: r }
}

function licenseBody(spdx, year, holder) {
  const id = String(spdx || 'MIT').trim()
  const who = String(holder || '').trim() || 'the author'
  if (id === 'MIT') {
    return 'MIT License\n\nCopyright (c) ' + year + ' ' + who + '\n\n' +
      'Permission is hereby granted, free of charge, to any person obtaining a copy\n' +
      'of this software and associated documentation files (the "Software"), to deal\n' +
      'in the Software without restriction, including without limitation the rights\n' +
      'to use, copy, modify, merge, publish, distribute, sublicense, and/or sell\n' +
      'copies of the Software, and to permit persons to whom the Software is\n' +
      'furnished to do so, subject to the following conditions:\n\n' +
      'The above copyright notice and this permission notice shall be included in all\n' +
      'copies or substantial portions of the Software.\n\n' +
      'THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR\n' +
      'IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,\n' +
      'FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE\n' +
      'AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER\n' +
      'LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,\n' +
      'OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE\n' +
      'SOFTWARE.\n'
  }
  if (id === 'CC0-1.0') {
    return 'This work is dedicated to the public domain under CC0 1.0 Universal.\n\nCopyright (c) ' + year + ' ' + who + '\n\nSee https://creativecommons.org/publicdomain/zero/1.0/ for the full text.\n'
  }
  if (id === 'UNLICENSED') {
    return 'Copyright (c) ' + year + ' ' + who + '\n\nAll rights reserved. Proprietary; do not copy, modify, or distribute without permission.\n'
  }
  return id + ' License\n\nCopyright (c) ' + year + ' ' + who + '\n\nThis work is licensed under the ' + id + ' license.\nFull text: https://spdx.org/licenses/' + encodeURIComponent(id) + '.html\n'
}

// Ensure clide.json + LICENSE exist so every published project carries complete
// metadata. .clideignore is ensured separately via getClideIgnorePatterns.
function ensureProjectFiles(projectRoot, metadata, license, remix, access, wish) {
  const written = []
  const manifestPath = path.join(projectRoot, MANIFEST_FILE)
  const existing = readManifest(projectRoot) || {}
  const merged = {
    schemaVersion: typeof existing.schemaVersion === 'number' ? existing.schemaVersion : 1,
    title: existing.title || metadata.title,
    summary: existing.summary !== undefined ? existing.summary : (metadata.summary || undefined),
    category: existing.category || metadata.category,
    desktopOnly: metadata.desktopOnly,
    tags: Array.isArray(existing.tags) && existing.tags.length ? existing.tags : metadata.tags,
    license: existing.license || license,
  }
  if (existing.remix) merged.remix = existing.remix
  else if (remix && remix.info) merged.remix = remix.info
  // `access` is the resolved declaration (flags win over the manifest), so a
  // --price run updates clide.json and the next flag-less publish keeps it.
  if (access) merged.access = access
  else if (existing.access) merged.access = existing.access
  if (wish && wish.action === 'detach') {
    delete merged.wish
  } else if (wish && wish.action === 'attach') {
    merged.wish = {
      hashKey: wish.hashKey,
      ...(wish.title ? { title: wish.title } : {}),
      ...(wish.note ? { note: wish.note } : {}),
    }
  } else if (existing.wish) {
    merged.wish = existing.wish
  }
  const nextText = JSON.stringify(merged, null, 2) + '\n'
  let prevText = ''
  try { prevText = readFileSync(manifestPath, 'utf8') } catch {}
  if (prevText !== nextText) {
    writeFileSync(manifestPath, nextText, 'utf8')
    written.push(MANIFEST_FILE)
  }
  const licensePath = path.join(projectRoot, LICENSE_FILE)
  if (!existsSync(licensePath)) {
    writeFileSync(licensePath, licenseBody(license, new Date().getFullYear(), process.env.PAEAN_AUTHOR || ''), 'utf8')
    written.push(LICENSE_FILE)
  }
  return written
}

function normalizedTags(tags) {
  const out = []
  for (const raw of tags) {
    for (const part of String(raw).split(',')) {
      const t = part.trim().toLowerCase()
      if (t && !out.includes(t)) out.push(t)
    }
  }
  return out
}

async function readJsonResponse(res, label) {
  const text = await res.text()
  let json
  try {
    json = JSON.parse(text)
  } catch {
    throw new Error(label + ' returned non-JSON ' + res.status + ': ' + text.slice(0, 300))
  }
  if (!res.ok || json.success === false) {
    throw new Error(label + ' ' + res.status + ': ' + (json.error || json.message || json.reason || text.slice(0, 300)))
  }
  return json
}

async function apiJson(pathname, token, body) {
  const res = await fetch(API_BASE + pathname, {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + token,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body || {}),
  })
  return await readJsonResponse(res, pathname)
}

async function apiRequest(method, pathname, token) {
  const res = await fetch(API_BASE + pathname, {
    method,
    headers: { Authorization: 'Bearer ' + token },
  })
  return await readJsonResponse(res, pathname)
}

function boundUpdate(args, state) {
  if (args.update === undefined && state.workspaceOrigin !== 'edit') return null
  const hashKey = args.update ?? state.squareAppHashKey
  if (!hashKey || state.squareAppHashKey !== hashKey || state.mode !== 'square' ||
      typeof state.workspaceHashKey !== 'string' || !state.workspaceHashKey.trim()) {
    throw new Error('Updating an existing work requires a matching Square app and workspace binding in .clide/publish.json.')
  }
  if (args.hostingOnly || args.handle !== undefined) throw new Error('An existing Square update cannot use --hosting-only or --handle.')
  return hashKey
}

function requirePublishToken() {
  const token = getPaeanToken()
  if (!token) throw new Error('Paean credentials not found. Run paean login, or configure PAEAN_AUTH_TOKEN for this process.')
  return token
}

async function currentVisibility(app, pathname, token) {
  // Square detail currently omits the listing status. The anonymous hash route
  // checks it before age access. /access accepts unlisted apps but rejects takedowns.
  const response = await fetch(API_BASE + pathname)
  const body = await response.json()
  if (response.ok && body.success === true && body.data?.hashKey === app.hashKey) return 'public'
  if (response.status === 403 && body.code === 'APP_AGE_RESTRICTED') return 'public'
  if (response.status === 404 && body.error === 'app not found') {
    const access = await apiRequest('GET', pathname + '/access', token)
    if (access.hashKey === app.hashKey && access.viewer === 'owner') return 'unlisted'
  }
  throw new Error('Could not verify the existing Square listing visibility for ' + app.hashKey + '.')
}

async function publishedSites(token, workspaceHashKey) {
  const artifacts = await apiRequest('GET', '/v2/workspace/' + encodeURIComponent(workspaceHashKey) + '/artifacts?kind=published-site&limit=500', token)
  if (artifacts.workspaceHashKey !== workspaceHashKey || !Array.isArray(artifacts.items)) throw new Error('Cannot verify publish history for the bound workspace.')
  return artifacts.items
}

async function verifyUpdate(hashKey, state, token) {
  const pathname = '/square/apps/' + encodeURIComponent(hashKey)
  const { data: app } = await apiRequest('GET', pathname, token)
  if (app?.hashKey !== hashKey || app.isOwner !== true || app.workspaceHashKey !== state.workspaceHashKey) {
    throw new Error('The active account does not own the bound Square app and workspace. Verify .clide/publish.json and the selected account.')
  }
  if (!app.publishedSiteHandle || (state.handle && app.publishedSiteHandle !== state.handle)) {
    throw new Error('The existing Square handle does not match the saved project. Refresh the binding before updating.')
  }
  if (typeof app.title !== 'string' || typeof app.summary !== 'string' ||
      typeof app.category !== 'string' || !Array.isArray(app.tags)) {
    throw new Error('Cannot preserve the current listing metadata from the Square app response.')
  }
  const visibility = await currentVisibility(app, pathname, token)
  const artifact = findEditArtifact(await publishedSites(token, state.workspaceHashKey), app.publishedSiteHandle)
  const layout = normalizeEditLayout(artifact?.metadata)
  if (!layout) throw new Error('Cannot verify the previous site directory and entry from workspace artifacts. No files were uploaded.')
  const artifactId = Number.isSafeInteger(artifact.id) && artifact.id > 0 ? artifact.id : undefined
  if (state.editArtifactId !== undefined && state.editArtifactId !== artifactId) {
    throw new Error('The latest published revision differs from this checkout. Check out the current work in a new directory and merge your local edits before publishing.')
  }
  if (state.editLayout !== undefined && JSON.stringify(normalizeEditLayout(state.editLayout)) !== JSON.stringify(layout)) {
    throw new Error('The saved site directory or entry differs from the latest workspace artifact. Refresh the checkout before updating.')
  }
  return { app, layout, visibility, artifactId }
}

async function updatedArtifactId(update, token) {
  const items = await publishedSites(token, update.app.workspaceHashKey)
  const handle = update.app.publishedSiteHandle
  const latest = findEditArtifact(items, handle)
  const previous = findEditArtifact(items.slice(items.indexOf(latest) + 1), handle)
  // A Square response has no artifact ID. Only advance the local binding if
  // exactly one deployment for this handle appeared since our preflight.
  if (!Number.isSafeInteger(latest?.id) || latest.id <= update.artifactId || previous?.id !== update.artifactId ||
      JSON.stringify(normalizeEditLayout(latest.metadata)) !== JSON.stringify(update.layout)) {
    throw new Error('The new deployment could not be uniquely identified in the workspace publish history.')
  }
  return latest.id
}

const LISTING_FIELDS = ['title', 'summary', 'category', 'tags', 'desktopOnly']

function updateListingMetadata(args, manifest, baseline, app) {
  const metadata = {}
  for (const key of LISTING_FIELDS) {
    const flag = key === 'tags' ? (args.tags.length ? normalizedTags(args.tags) : undefined) : args[key]
    const local = manifest?.[key]
    const edited = baseline && local !== undefined && JSON.stringify(local) !== JSON.stringify(baseline[key])
    metadata[key] = flag ?? (edited ? local : app?.[key] ?? baseline?.[key] ?? local)
  }
  return metadata
}

// A workspace handed over by paean-remix still holds the upstream clone. Zip
// import adds and overwrites but never removes, so on the FIRST publish into
// such a workspace drop every file that is not in this archive — otherwise
// upstream files the remix deleted (or renamed) locally would ship under the
// new listing. Later publishes are ordinary republishes and are left alone.
async function pruneWorkspaceLeftovers(token, workspaceHashKey, archiveFiles) {
  const keep = new Set(archiveFiles)
  const listing = await apiRequest('GET', '/v2/workspace/' + encodeURIComponent(workspaceHashKey) + '/files?limit=5000', token)
  const entries = Array.isArray(listing.entries) ? listing.entries : []
  const stale = entries.map(e => String(e.path || '')).filter(p => p && !keep.has(p))
  const removed = []
  for (const p of stale) {
    await apiRequest('DELETE', '/v2/workspace/' + encodeURIComponent(workspaceHashKey) + '/file?path=' + encodeURIComponent(p), token)
    removed.push(p)
  }
  return { removed, truncated: listing.truncated === true }
}

async function createWorkspace(token, metadata) {
  const json = await apiJson('/v2/workspace', token, {
    title: metadata.title,
    description: metadata.summary,
    goal: 'Published via the Paean publish skill.',
    tags: metadata.tags,
  })
  if (!json.workspace || !json.workspace.hashKey) throw new Error('Workspace API response missing workspace.hashKey')
  return json.workspace.hashKey
}

async function importZipDirect(token, workspaceHashKey, zipData, pathPrefix) {
  const form = new FormData()
  form.append('archive', new Blob([zipData], { type: 'application/zip' }), 'project.zip')
  if (pathPrefix) form.append('path', pathPrefix)
  const res = await fetch(API_BASE + '/v2/workspace/' + encodeURIComponent(workspaceHashKey) + '/files/zip', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token },
    body: form,
  })
  return await readJsonResponse(res, '/v2/workspace/:hashKey/files/zip')
}

async function importZipViaPresign(token, workspaceHashKey, zipData, pathPrefix) {
  const pre = await apiJson('/v2/workspace/' + encodeURIComponent(workspaceHashKey) + '/files/zip/presign', token, {})
  if (!pre.uploadUrl || !pre.stagingKey) throw new Error('Presign response missing uploadUrl or stagingKey')
  const put = await fetch(pre.uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/zip' },
    body: zipData,
  })
  if (!put.ok) {
    const text = await put.text().catch(() => '')
    throw new Error('Signed zip upload ' + put.status + ': ' + text.slice(0, 300))
  }
  return await apiJson('/v2/workspace/' + encodeURIComponent(workspaceHashKey) + '/files/zip/commit', token, {
    stagingKey: pre.stagingKey,
    path: pathPrefix || undefined,
  })
}

async function importZip(token, workspaceHashKey, zipData, pathPrefix) {
  if (zipData.length > DIRECT_ZIP_UPLOAD_MAX_BYTES) {
    return await importZipViaPresign(token, workspaceHashKey, zipData, pathPrefix)
  }
  return await importZipDirect(token, workspaceHashKey, zipData, pathPrefix)
}

function verifyUpdatedFiles(result, workspaceHashKey, pathPrefix, files) {
  const expected = new Set(files.map(file => path.posix.join(pathPrefix, file)))
  const wrongWorkspace = result.workspaceHashKey !== undefined && result.workspaceHashKey !== workspaceHashKey
  const wrongCount = (result.fileCount ?? result.files?.length) !== expected.size
  const wrongFiles = result.files !== undefined && (!Array.isArray(result.files) ||
    result.files.length !== expected.size || new Set(result.files).size !== expected.size ||
    result.files.some(file => !expected.has(file)))
  if (wrongWorkspace || wrongCount || wrongFiles || result.skipped?.length) {
    throw new Error('The workspace did not confirm every uploaded file at the intended path. Inspect the import before retrying. The site was not republished.')
  }
}

async function publishSquare(token, workspaceHashKey, metadata, remix, handle, access, wish, update) {
  const body = {
    workspaceHashKey,
    title: metadata.title,
    summary: metadata.summary,
    category: metadata.category,
    desktopOnly: metadata.desktopOnly,
    tags: metadata.tags,
    pathPrefix: update?.layout.pathPrefix ?? '',
    indexFile: update?.layout.indexFile ?? 'index.html',
    visibility: update?.visibility ?? 'public',
  }
  // Omitted entirely when not requested, so the server keeps the app's current
  // subdomain (or assigns a random one on first publish).
  if (handle) body.handle = handle
  // Omitted when nothing is declared: the server keeps the listing's current
  // access model (free on a first publish). Never sent for hosting-only.
  if (access) body.access = access
  if (remix && remix.parent) {
    // Primary upstream for legacy columns/provenance.
    body.remixOfHashKey = remix.parent
    // Full declared parent set. The backend dedupes this with remixOfHashKey
    // and records SquareRemixEdge rows for the multi-parent DAG.
    body.remixOfHashKeys = remix.parents.map(p => p.hashKey).filter(Boolean)
  }
  if (wish && wish.action === 'detach') {
    body.wishHashKey = null
  } else if (wish && wish.action === 'attach') {
    body.wishHashKey = wish.hashKey
    if (wish.note !== undefined) body.wishNote = wish.note
  }
  let json
  try {
    json = await apiJson('/square/publish', token, body)
  } catch (err) {
    throw handle ? explainHandleFailure(err, handle) : err
  }
  if (!json.data || !json.data.playUrl || !json.data.hashKey) throw new Error('Square publish response missing data.playUrl or data.hashKey')
  return json.data
}

async function publishHostingOnly(token, zipData, handle) {
  const form = new FormData()
  form.append('archive', new Blob([zipData], { type: 'application/zip' }), 'site.zip')
  if (handle) form.append('handle', handle)
  let json
  try {
    const res = await fetch(API_BASE + '/publish/clide', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token },
      body: form,
    })
    json = await readJsonResponse(res, '/publish/clide')
  } catch (err) {
    throw handle ? explainHandleFailure(err, handle) : err
  }
  const data = json.data || json
  if (!data.handle || !data.url) throw new Error('Clide hosting response missing data.handle or data.url')
  return data
}

// The subdomain rejections are the ones a caller can actually act on, so turn
// the raw status line into a concrete next step. Anything else passes through.
function explainHandleFailure(err, handle) {
  const message = err instanceof Error ? err.message : String(err)
  if (/\b402\b/.test(message)) {
    return new Error(
      'Choosing the subdomain "' + handle + '" requires an active Paean subscription (free accounts get an auto-assigned one).\n' +
      'Either upgrade at https://one.paean.ai, or re-run without --handle to publish under an assigned subdomain.\n' +
      'Server said: ' + message,
    )
  }
  if (/\b409\b/.test(message)) {
    return new Error(
      'The subdomain "' + handle + '" is already taken by another account. Pick a different --handle.\n' +
      'Server said: ' + message,
    )
  }
  if (/\b400\b/.test(message)) {
    // The server states the actual reason (too short, bad characters, reserved
    // name); quote it rather than guessing which rule was hit.
    return new Error(
      'The subdomain "' + handle + '" was rejected. Pick a different --handle.\n' +
      'Server said: ' + message,
    )
  }
  return err
}

async function unlistSquareApp(hashKey, token) {
  const res = await fetch(API_BASE + '/square/apps/' + encodeURIComponent(hashKey), {
    method: 'DELETE',
    headers: { Authorization: 'Bearer ' + token },
  })
  return await readJsonResponse(res, '/square/apps/:hashKey')
}

async function findSquareAppByHandle(handle, token) {
  const res = await fetch(API_BASE + '/square/apps/by-handle/' + encodeURIComponent(handle), {
    method: 'GET',
    headers: { Authorization: 'Bearer ' + token },
  })
  if (res.status === 404) {
    await res.text()
    return null
  }
  const json = await readJsonResponse(res, '/square/apps/by-handle/:handle')
  const app = json.data || json.app || json
  if (!app || typeof app.hashKey !== 'string' || !app.hashKey) {
    throw new Error('/square/apps/by-handle/:handle response missing data.hashKey')
  }
  return app
}

async function unpublishHandle(handle, token, allowMissing = false) {
  const res = await fetch(API_BASE + '/publish/' + encodeURIComponent(handle), {
    method: 'DELETE',
    headers: { Authorization: 'Bearer ' + token },
  })
  if (allowMissing && res.status === 404) {
    await res.text()
    return { handle, deletedObjects: 0, alreadyDeleted: true }
  }
  return await readJsonResponse(res, '/publish/:handle')
}

async function confirmPublicPublish(args, summary, publishDir, projectRoot, metadata, effectiveHandle, access, update) {
  if (args.yes) return
  if (!process.stdin.isTTY) {
    throw new Error(update ? 'Re-run with --yes to update the existing Square work.' : 'Public hosting requires confirmation. Re-run with --yes after confirming the public *.clide.app site' + (args.hostingOnly ? ' (no Square listing).' : ' and Apps Square listing.'))
  }
  console.log('')
  console.log(args.hostingOnly ? 'Public Clide hosting confirmation (no Square listing)' : 'Public Apps Square publish confirmation')
  console.log('This will upload ' + summary.fileCount + ' files (' + summary.totalBytes + ' bytes) from ' + (relativeUnix(projectRoot, publishDir) || '.') + '.')
  if (update) {
    console.log('Updating ' + update.app.hashKey + ' at ' + effectiveHandle + '.clide.app (gallery visibility: ' + update.visibility + ').')
  } else if (effectiveHandle) {
    console.log('The site will be reachable at https://' + effectiveHandle + '.clide.app/' + (args.hostingOnly ? ' and will not be listed in Apps Square.' : ' and listed publicly in Paean Apps Square.'))
    if (args.handle) console.log('Claiming that subdomain needs an active paid Paean subscription and costs 30 credits (vs 5 for an assigned one).')
    else if (args.hostingOnly) console.log('Reusing the hosting handle saved in .clide/publish.json.')
    if (!args.hostingOnly) console.log('If the app is already live on a different subdomain, that old URL stops working.')
  } else if (args.hostingOnly) {
    console.log('The site will receive an assigned *.clide.app URL and will not be listed in Apps Square.')
  } else {
    console.log('The app will be listed publicly in Paean Apps Square and reachable at a *.clide.app URL.')
  }
  console.log('Title: ' + metadata.title)
  if (access && access.model === 'paid') {
    console.log('PAID app: players watch the demo for free and pay ' + access.price.amount + ' credits once to enter the full app (platform keeps 20%).')
    console.log('Standalone https://<handle>.clide.app/ visits: ' + (access.standalone || 'demo') + '.')
    if (access.products && access.products.length) console.log('Products: ' + access.products.map(p => p.sku + ' (' + p.amount + ' credits)').join(', '))
  } else if (access && access.model === 'free' && (args.free || args.standalone !== undefined)) {
    console.log('FREE app' + (access.standalone ? '; standalone policy: ' + access.standalone : '') + '.')
  }
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout })
  const answer = await new Promise(resolve => rl.question('Type "publish" to continue: ', resolve))
  rl.close()
  if (String(answer).trim().toLowerCase() !== 'publish') throw new Error('Publish cancelled.')
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  if (args.help) {
    console.log(usage())
    return
  }
  const projectRoot = process.cwd()

  if (args.delete) {
    const token = getPaeanToken()
    if (!token) throw new Error('Paean credentials not found. Run paean login, or configure PAEAN_AUTH_TOKEN for this process.')
    const state = loadState(projectRoot)
    const savedHandle = (typeof state.handle === 'string' && state.handle) ||
      (typeof state.lastDeletedHandle === 'string' && state.lastDeletedHandle) || undefined
    const handle = args.handle || savedHandle

    if (state.mode === 'square' && args.handle && savedHandle && args.handle !== savedHandle) {
      throw new Error('--handle ' + args.handle + ' does not match the Square project\'s saved handle ' + savedHandle + '. Refusing to unlist one app while deleting another site.')
    }
    const savedSquareAppHashKey = typeof state.squareAppHashKey === 'string' && state.squareAppHashKey
      ? state.squareAppHashKey
      : undefined
    let linkedApp
    if (handle) {
      console.log('Checking whether ' + handle + '.clide.app belongs to a Square listing...')
      linkedApp = await findSquareAppByHandle(handle, token)
    }
    if (savedSquareAppHashKey && linkedApp && linkedApp.hashKey !== savedSquareAppHashKey) {
      throw new Error('Saved squareAppHashKey ' + savedSquareAppHashKey + ' does not match the app currently linked to ' + handle + '.clide.app (' + linkedApp.hashKey + '). Refusing to delete either target.')
    }
    const squareAppHashKey = savedSquareAppHashKey || (linkedApp && linkedApp.hashKey) || undefined
    if (state.mode === 'square' && !squareAppHashKey) {
      throw new Error('Saved publish state says mode "square" but has no squareAppHashKey. Refusing to delete the hosted site because that could leave a listed Square app pointing to a missing page. Unlist the app through DELETE /square/apps/:hashKey after resolving its hashKey.')
    }
    if (squareAppHashKey) {
      console.log('Unlisting Square app ' + squareAppHashKey + ' before deleting its hosted site...')
      await unlistSquareApp(squareAppHashKey, token)
      markStateUnpublished(projectRoot, { handle, squareAppHashKey, siteDeleted: false })

      let hosted = { handle, deletedObjects: 0, alreadyDeleted: false }
      if (handle) {
        console.log('Deleting Clide hosting for ' + handle + '.clide.app...')
        try {
          // A 404 is success here: older publish.mjs versions could already
          // delete the site while leaving the Square row listed.
          hosted = await unpublishHandle(handle, token, true)
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err)
          throw new Error('Square app ' + squareAppHashKey + ' was unlisted safely, but deleting ' + handle + '.clide.app failed. The gallery no longer points at a broken site; retry --delete to finish hosting cleanup. Server said: ' + message)
        }
        markStateUnpublished(projectRoot, { handle, squareAppHashKey, siteDeleted: true })
      }
      console.log(JSON.stringify({
        success: true,
        action: 'delete',
        mode: 'square',
        squareAppHashKey,
        unlistedFromSquare: true,
        handle: hosted.handle || handle || null,
        siteDeleted: !!handle,
        siteAlreadyDeleted: !!hosted.alreadyDeleted,
        deletedObjects: hosted.deletedObjects || 0,
        stateFile: path.join(CLIDE_STATE_DIR, CLIDE_STATE_FILE),
      }, null, 2))
      return
    }

    if (!handle) throw new Error('No direct-hosting handle specified and no saved .clide/publish.json handle found.')
    console.log('Deleting direct Clide hosting for ' + handle + '.clide.app...')
    const result = await unpublishHandle(handle, token)
    markStateUnpublished(projectRoot, { handle, siteDeleted: true })
    console.log(JSON.stringify({
      success: true,
      action: 'delete',
      mode: 'hosting-only',
      unlistedFromSquare: false,
      handle: result.handle || handle,
      siteDeleted: true,
      siteAlreadyDeleted: false,
      deletedObjects: result.deletedObjects,
      stateFile: path.join(CLIDE_STATE_DIR, CLIDE_STATE_FILE),
    }, null, 2))
    return
  }

  const previousState = loadState(projectRoot)
  const updateHash = boundUpdate(args, previousState)
  const updateToken = updateHash && !args.dryRun ? requirePublishToken() : undefined
  const update = updateToken ? await verifyUpdate(updateHash, previousState, updateToken) : null
  const layout = updateHash ? update?.layout ?? normalizeEditLayout(previousState.editLayout) : null
  if (previousState.workspaceOrigin === 'edit' && !layout) {
    throw new Error('This checkout has no verified site directory and entry. Restore the deployment layout before publishing.')
  }
  const indexFile = layout?.indexFile ?? 'index.html'
  const checkoutDir = previousState.workspaceOrigin === 'edit' ? previousState.publishDir || layout.pathPrefix || '.' : undefined
  const publishDir = await resolvePublishDir(projectRoot, args.dir || checkoutDir, indexFile)
  const previousHostingHandle = previousState.mode === 'hosting-only' && typeof previousState.handle === 'string'
    ? previousState.handle
    : undefined
  if (args.hostingOnly && previousHostingHandle && args.handle && args.handle !== previousHostingHandle) {
    throw new Error('This project is already hosted at ' + previousHostingHandle + '.clide.app. Refusing to create a second site implicitly; rename or delete the existing deployment explicitly first.')
  }
  const effectiveHandle = updateHash ? update?.app.publishedSiteHandle ?? previousState.handle : args.hostingOnly ? (args.handle || previousHostingHandle) : args.handle
  // Only use a caller-selected transcript or the project's reserved snapshot.
  // Never guess from the newest conversation in a user's global history.
  const sessionFile = args.noSession ? undefined : args.sessionJsonl ?? (!args.hostingOnly ? process.env.PAEAN_SESSION_JSONL || undefined : undefined)
  const defaultSession = path.join(projectRoot, '.clide', 'creation-session.jsonl')
  const sessionSource = sessionFile !== undefined ? path.resolve(projectRoot, sessionFile)
    : !args.noSession && !args.hostingOnly && existsSync(defaultSession) ? defaultSession : undefined
  const preparedSession = sessionSource ? readSession(sessionSource) : undefined
  const selectedHistory = preparedSession && (args.noGit ? {status:'skipped'} : inspectGit(projectRoot))
  const sessionPlan = preparedSession ? { status: 'prepared', private: true, gitHistory: sessionHistory(selectedHistory), ...sessionSummary(preparedSession) }
    : args.noSession || args.hostingOnly ? { status: 'skipped', reason: args.noSession ? 'user-opt-out' : 'hosting-only' }
      : { status: 'pending', reason: 'missing-session-jsonl' }
  const serverRuntime = detectServerRuntime(projectRoot)
  const compatibility = runtimeCompatibility(serverRuntime, args.allowStaticOnly)
  const patterns = getClideIgnorePatterns(projectRoot, !args.dryRun && !updateHash)
  const files = collectFiles(projectRoot, publishDir, patterns)
  if (!files.includes(indexFile)) throw new Error('Publish archive must include ' + indexFile + ' after .clideignore filtering.')
  if (files.length === 0) throw new Error('Publish archive would contain no files.')

  const manifest = updateHash ? readManifest(projectRoot) : null
  if (updateHash && existsSync(path.join(projectRoot, MANIFEST_FILE)) && (!manifest || Array.isArray(manifest))) {
    throw new Error('Correct the invalid clide.json before updating this work.')
  }
  const resolvedTitle = updateHash ? { source: args.title ? 'flag' : 'existing Square app / edited manifest' } : resolveTitle(projectRoot, publishDir, args)
  const metadata = updateHash ? updateListingMetadata(args, manifest, previousState.editMetadata, update?.app) : {
    title: resolvedTitle.title,
    summary: resolveSummary(projectRoot, args),
    category: resolveCategory(projectRoot, args),
    ...resolveDeviceDistribution(projectRoot, args),
    tags: resolveTags(projectRoot, args),
  }
  const license = updateHash ? manifest?.license : resolveLicense(projectRoot, args)
  const remix = updateHash ? null : resolveRemix(projectRoot)
  const accessOptions = args.price !== undefined || args.free || args.standalone !== undefined || args.products.length > 0
  if (update && accessOptions && (!update.app.access || !Array.isArray(update.app.access.products))) {
    throw new Error('Cannot change pricing without the current complete Square access catalogue.')
  }
  const access = args.hostingOnly || (updateHash && !accessOptions) ? null
    : resolveAccess(projectRoot, args, updateHash ? update?.app.access ?? previousState.access ?? null : undefined)
  const wish = updateHash && !args.wish && !args.noWish && args.wishNote === undefined ? null : resolveWish(projectRoot, args)
  const titleWarning = resolvedTitle.source === 'directory-name'
    ? 'Title fell back to the directory name. Pass --title with a name that reflects the game theme/gameplay.'
    : undefined
  const summary = archiveSummary(publishDir, files)
  const secretFindings = scanSecrets(publishDir, files)
  const mediaWarnings = assetWarnings(publishDir, files, !args.hostingOnly)
  if (secretFindings.length > 0 && !args.allowSecrets) {
    throw new Error('Publish blocked: possible secrets found in included files:\n' + secretFindings.slice(0, 10).map(f => '  - ' + f.file + ' (' + f.kind + ')').join('\n') + (secretFindings.length > 10 ? '\n  ...and ' + (secretFindings.length - 10) + ' more' : '') + '\nAdd patterns to .clideignore or rerun with --allow-secrets if this is intentional.')
  }

  if (args.dryRun) {
    console.log(JSON.stringify({
      success: true,
      action: 'dry-run',
      publishDir: relativeUnix(projectRoot, publishDir) || '.',
      mode: args.hostingOnly ? 'hosting-only' : 'square',
      destination: updateHash ? 'Existing Square work and Clide site' : args.hostingOnly ? 'Clide hosting only (*.clide.app; no Apps Square listing)' : 'Paean Apps Square public listing + *.clide.app',
      ...(updateHash ? {
        squareAppHashKey: updateHash, workspaceHashKey: previousState.workspaceHashKey, editLayout: layout,
        verification: 'Local preview. Ownership, deployment layout, visibility and live listing metadata are verified before upload.',
      } : {}),
      creationSession: sessionPlan,
      ignoredBy: CLIDE_IGNORE_FILE,
      writesLocalState: false,
      // null = let the server keep the current subdomain or assign a random
      // one. A value here is a subscriber-only claim, verified on publish.
      requestedHandle: args.handle || null,
      effectiveHandle: effectiveHandle || null,
      effectiveHandleSource: args.handle ? 'flag' : updateHash || previousHostingHandle ? 'saved-state' : 'server-assigned',
      requestedUrl: effectiveHandle ? 'https://' + effectiveHandle + '.clide.app/' : null,
      runtimeCompatibility: compatibility,
      metadata,
      license,
      titleSource: resolvedTitle.source,
      titleWarning,
      assetWarnings: mediaWarnings,
      remix: remix ? { parent: remix.parent, parents: remix.parents } : null,
      wish,
      // null = keep the listing's current model (free on a first publish).
      access,
      secretScan: {
        status: secretFindings.length > 0 ? 'allowed-by-flag' : 'passed',
        findings: secretFindings,
      },
      ...summary,
    }, null, 2))
    return
  }

  if (compatibility.status === 'blocked') {
    throw new Error('Publish blocked: ' + compatibility.reason + ' Detected ' + compatibility.detected.configFile + ' (' + compatibility.detected.features.join(', ') + '). Use the project\'s Worker deployment workflow, or pass --allow-static-only only after the user accepts that backend/API features will not work.')
  }

  await confirmPublicPublish(args, summary, publishDir, projectRoot, metadata, effectiveHandle, access, update)
  if (mediaWarnings.length > 0) {
    console.warn('Asset warnings:')
    for (const warning of mediaWarnings) console.warn('  - ' + warning)
  }
  const token = updateToken ?? requirePublishToken()
  const ensuredFiles = args.hostingOnly || updateHash ? [] : ensureProjectFiles(projectRoot, metadata, license, remix, access, wish)
  if (ensuredFiles.length > 0) console.log('Wrote project metadata: ' + ensuredFiles.join(', '))
  const zip = await zipFiles(publishDir, files)
  try {
    if (args.hostingOnly) {
      console.log('Uploading ' + files.length + ' files from ' + (relativeUnix(projectRoot, publishDir) || '.') + ' to Clide hosting only...')
      const hosted = await publishHostingOnly(token, zip.data, effectiveHandle)
      saveState(projectRoot, {
        mode: 'hosting-only',
        creationSession: preparedSession ? { status: 'pending', reason: 'session-submission-not-finished' } : sessionPlan,
        handle: hosted.handle,
        url: hosted.url,
        archiveUrl: hosted.archiveUrl,
        publishDir,
        fileCount: hosted.fileCount || summary.fileCount,
        totalBytes: hosted.totalBytes || summary.totalBytes,
        title: metadata.title,
        category: metadata.category,
        desktopOnly: metadata.desktopOnly,
      })
      const creationSession = preparedSession
        ? await submitSession({ apiBase: API_BASE, token, selectedHistory, prepared: preparedSession }) : sessionPlan
      saveSessionResult(projectRoot, creationSession)
      console.log(JSON.stringify({
        success: true,
        action: 'publish',
        mode: 'hosting-only',
        listedInSquare: false,
        creationSession,
        workflowComplete: creationSession.status !== 'pending',
        handle: hosted.handle,
        requestedHandle: args.handle || null,
        url: hosted.url,
        archiveUrl: hosted.archiveUrl || null,
        status: 'hosted',
        title: metadata.title,
        titleSource: resolvedTitle.source,
        titleWarning,
        assetWarnings: mediaWarnings,
        license,
        wroteProjectFiles: ensuredFiles,
        fileCount: hosted.fileCount || summary.fileCount,
        totalBytes: hosted.totalBytes || summary.totalBytes,
        stateFile: path.join(CLIDE_STATE_DIR, CLIDE_STATE_FILE),
      }, null, 2))
      return
    }
    const state = previousState
    let workspaceHashKey = typeof state.workspaceHashKey === 'string' && state.workspaceHashKey ? state.workspaceHashKey : undefined
    if (!workspaceHashKey) {
      console.log('Creating Paean workspace...')
      workspaceHashKey = await createWorkspace(token, metadata)
    } else {
      console.log('Reusing Paean workspace ' + workspaceHashKey + '...')
    }
    console.log('Uploading ' + files.length + ' files from ' + (relativeUnix(projectRoot, publishDir) || '.') + ' to workspace...')
    let importPath = layout?.pathPrefix
    // The workspace importer unwraps a single common leading directory.
    // Add it back for checkouts whose custom entry and all assets live under it.
    if (update && files[0].includes('/')) {
      const firstDirectory = files[0].split('/')[0]
      if (files.every(file => file.startsWith(firstDirectory + '/'))) importPath = path.posix.join(importPath || '', firstDirectory)
    }
    if (update?.artifactId && state.editArtifactId === undefined) {
      // Upgrade legacy local bindings before the first write so an interrupted
      // release leaves a known revision for the next invocation.
      writeState(projectRoot, { ...state, workspaceOrigin: 'edit', editLayout: layout, editArtifactId: update.artifactId })
    }
    const imported = await importZip(token, workspaceHashKey, zip.data, importPath)
    if (update) verifyUpdatedFiles(imported, workspaceHashKey, layout.pathPrefix, files)
    if (!update && state.workspaceOrigin === 'remix' && !state.publishedAt) {
      const pruned = await pruneWorkspaceLeftovers(token, workspaceHashKey, files)
      if (pruned.removed.length) {
        console.log('Removed ' + pruned.removed.length + ' clone-only file(s) from the reused remix workspace: ' +
          pruned.removed.slice(0, 5).join(', ') + (pruned.removed.length > 5 ? ', ...' : ''))
      }
      if (pruned.truncated) console.log('Warning: workspace listing was truncated; some clone-only files may remain.')
    }
    console.log(update ? 'Updating existing Square work...' : 'Publishing public Square listing...')
    const app = await publishSquare(token, workspaceHashKey, metadata, remix, args.handle, access, wish, update)
    if (update && (app.hashKey !== updateHash || app.publishedSiteHandle !== update.app.publishedSiteHandle)) {
      throw new Error('The publish response differs from the bound Square app or handle. The remote release requires inspection. The saved binding was preserved.')
    }
    const shareUrl = 'https://www.8x.gg/apps/' + encodeURIComponent(app.hashKey)
    // Persist the successful public release before the optional network follow-up:
    // an interrupted backup must never erase the handle/hash needed for recovery.
    const savedState = saveState(projectRoot, {
      mode: 'square',
      workspaceOrigin: update ? 'edit' : undefined,
      editLayout: update?.layout,
      editArtifactId: update?.artifactId,
      // Save the local values we have already accounted for. A later remote
      // edit or one-off CLI override must not be reset by the same local file.
      editMetadata: update ? Object.fromEntries(LISTING_FIELDS.map(key => [key, manifest?.[key]])) : undefined,
      handle: app.publishedSiteHandle,
      workspaceHashKey,
      squareAppHashKey: app.hashKey,
      url: shareUrl,
      shareUrl,
      playUrl: app.playUrl,
      publishDir,
      fileCount: imported.fileCount || summary.fileCount,
      totalBytes: imported.totalBytes || summary.totalBytes,
      title: metadata.title,
      category: metadata.category,
      desktopOnly: metadata.desktopOnly,
      remix: remix ? { parent: remix.parent, parents: remix.parents } : undefined,
      access: app.access || access || undefined,
      creationSession: preparedSession ? { status: 'pending', reason: 'session-submission-not-finished' } : sessionPlan,
    })
    if (update?.artifactId) {
      try {
        savedState.editArtifactId = await updatedArtifactId(update, token)
        writeState(projectRoot, savedState)
      } catch (error) {
        throw new Error('Square published ' + shareUrl + ', but revision verification failed. The prior revision binding was kept. Check out the current work in a new directory and compare before publishing again. ' + error.message)
      }
    }
    const creationSession = preparedSession
      ? await submitSession({ apiBase: API_BASE, token, selectedHistory, prepared: preparedSession, appHash: app.hashKey }) : sessionPlan
    saveSessionResult(projectRoot, creationSession)
    console.log(JSON.stringify({
      success: true,
      action: 'publish',
      workspaceHashKey,
      squareAppHashKey: app.hashKey,
      creationSession,
      workflowComplete: creationSession.status !== 'pending',
      url: shareUrl,
      shareUrl,
      playUrl: app.playUrl,
      handle: app.publishedSiteHandle || null,
      requestedHandle: args.handle || null,
      status: app.status || (update?.visibility === 'unlisted' ? 'unlisted' : 'listed'),
      // The server's view of how the app is sold (free / paid + price,
      // standalone policy, products) — what the listing actually says.
      access: app.access || null,
      shellUrl: app.publishedSiteHandle ? 'https://' + app.publishedSiteHandle + '.8x.gg/' : null,
      title: metadata.title,
      titleSource: resolvedTitle.source,
      titleWarning,
      assetWarnings: mediaWarnings,
      license,
      remix: remix ? {
        parent: remix.parent,
        parents: remix.parents,
        api: {
          remixOfHashKey: remix.parent,
          remixOfHashKeys: remix.parents.map(p => p.hashKey).filter(Boolean),
        },
      } : null,
      wish: app.wish || (wish && wish.action === 'attach' ? { hashKey: wish.hashKey, note: wish.note || null } : null),
      wroteProjectFiles: ensuredFiles,
      fileCount: imported.fileCount || summary.fileCount,
      totalBytes: imported.totalBytes || summary.totalBytes,
      stateFile: path.join(CLIDE_STATE_DIR, CLIDE_STATE_FILE),
    }, null, 2))
  } finally {
    zip.cleanup()
  }
}

main().catch(err => {
  console.error(err instanceof Error ? err.message : String(err))
  process.exitCode = 1
})
