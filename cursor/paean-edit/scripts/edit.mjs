#!/usr/bin/env node
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { findEditArtifact, normalizeEditLayout } from './edit-layout.mjs'
import { getPaeanToken, resolveApiBase } from './paean-auth.mjs'

const usage = `Usage: edit.mjs <Square hash or URL> [--dir <new-project-dir>] [--dry-run]
       edit.mjs --list

Download your own Square workspace for editing. A matching local project is
resumed in place. The default directory is ./paean-edit-<Square hash>.`
const hashPattern = /^[A-Za-z0-9_-]{1,128}$/

function parseRef(ref) {
  if (hashPattern.test(ref)) return { hash: ref }
  const url = new URL(ref.includes('://') ? ref : 'https://' + ref)
  if (['http:', 'https:'].includes(url.protocol) && !url.port && !url.username && !url.password) {
    if (['8x.gg', 'www.8x.gg', 'x.8x.gg'].includes(url.hostname)) {
      const match = url.pathname.match(/^\/(?:apps\/|pub\/)?([\w-]+)\/?$/)
      if (match && hashPattern.test(match[1])) return { hash: match[1] }
    } else {
      const match = url.hostname.match(/^([a-z0-9-]+)\.(?:clide\.app|8x\.gg)$/)
      if (match) return { handle: match[1] }
    }
  }
  throw new Error('Use a Square hash, Square app link or Clide play URL. Use --list to find a work by title.')
}

function makeClient(token) {
  const base = resolveApiBase()
  async function get(route) {
    const response = await fetch(base + route, { headers: { Authorization: 'Bearer ' + token }, redirect: 'error' })
    if (!response.ok) {
      const hint = response.status === 401 ? ' Check paean status and sign in to the publishing account.' : ''
      throw new Error('GET ' + route + ' returned HTTP ' + response.status + '.' + hint)
    }
    return response
  }
  async function json(route) {
    const body = await (await get(route)).json()
    if (body.success !== true) throw new Error('Unsuccessful Paean response for ' + route)
    return body
  }
  return { get, json }
}

function listingMetadata(app) {
  const { title, summary, category, tags, desktopOnly } = app
  return { title, summary, category, tags, desktopOnly }
}

function boundTo(dir, app) {
  const file = path.join(dir, '.clide', 'publish.json')
  if (!existsSync(file)) return false
  try {
    const state = JSON.parse(readFileSync(file, 'utf8'))
    return state.mode === 'square' && state.squareAppHashKey === app.hashKey &&
      state.workspaceHashKey === app.workspaceHashKey
  } catch {
    throw new Error('Cannot verify the local publish state in ' + dir)
  }
}

function destinationState(dir, app) {
  const stat = lstatSync(dir, { throwIfNoEntry: false })
  if (!stat) return 'new'
  if (stat.isDirectory() && boundTo(dir, app)) return 'resume'
  throw new Error('Destination already exists: ' + dir + '. Choose a new --dir or the project bound to this work.')
}

// Use workspace-relative names and create regular files exclusively inside
// fresh staging. Never restore a remote Git pointer or local publish binding.
function projectPath(name) {
  if (typeof name !== 'string' || !name || /[\\:\x00-\x1f]/.test(name)) throw new Error('Invalid workspace file path')
  const parts = name.split('/')
  if (parts.some(p => !p || p === '.' || p === '..')) throw new Error('Invalid workspace file path: ' + name)
  if (parts.some(p => ['.git', '.clide'].includes(p.toLowerCase()))) return false
  if (process.platform === 'win32' && parts.some(p => /[<>"|?*]|[ .]$/.test(p) || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(p))) {
    throw new Error('Cannot represent workspace path on Windows: ' + name)
  }
  return true
}

async function listFiles(api, ws, hash) {
  const list = await api.json(ws + '/files?limit=5000')
  if (list.workspaceHashKey !== hash || list.truncated !== false || !Array.isArray(list.entries)) {
    throw new Error('Cannot download a complete file list for the original workspace (missing, mismatched or truncated).')
  }
  const files = new Map()
  for (const entry of list.entries) {
    if (!projectPath(entry.path)) continue
    if (files.has(entry.path) || !Number.isSafeInteger(entry.size) || entry.size < 0 ||
        !(entry.generation || entry.updatedAt)) throw new Error('Invalid workspace file record for ' + entry.path)
    files.set(entry.path, entry)
  }
  return files
}

function sameFiles(before, after) {
  return before.size === after.size && [...before.values()].every(entry => {
    const current = after.get(entry.path)
    return current && current.size === entry.size &&
      (current.generation || current.updatedAt) === (entry.generation || entry.updatedAt)
  })
}

async function download(api, ws, app, dir) {
  const files = await listFiles(api, ws, app.workspaceHashKey)
  if (!files.size) throw new Error('The original workspace contains no project files.')
  const entries = [...files.values()]
  for (let i = 0; i < entries.length; i += 8) {
    const batch = await Promise.allSettled(entries.slice(i, i + 8).map(async entry => {
      const response = await api.get(ws + '/file/raw?path=' + encodeURIComponent(entry.path))
      const data = Buffer.from(await response.arrayBuffer())
      if (data.length !== entry.size) throw new Error('Workspace file size changed during download: ' + entry.path)
      const local = path.join(dir, entry.path)
      mkdirSync(path.dirname(local), { recursive: true })
      writeFileSync(local, data, { flag: 'wx' })
    }))
    const failed = batch.find(result => result.status === 'rejected')
    if (failed) throw failed.reason
  }
  if (!sameFiles(files, await listFiles(api, ws, app.workspaceHashKey))) {
    throw new Error('Workspace files changed during download. Run the checkout again for a consistent copy.')
  }
  return files.size
}

function writeJson(file, value) {
  writeFileSync(file, JSON.stringify(value, null, 2) + '\n', { flag: 'wx' })
}

async function run() {
  const { positionals, values } = parseArgs({ allowPositionals: true, options: {
    dir: { type: 'string' }, list: { type: 'boolean' }, 'dry-run': { type: 'boolean' },
    help: { type: 'boolean', short: 'h' },
  } })
  if (values.help) return console.log(usage)
  if (values.list ? positionals.length || values.dir || values['dry-run'] : positionals.length !== 1) throw new Error(usage)
  const ref = values.list ? undefined : parseRef(positionals[0])
  const token = getPaeanToken()
  if (!token) throw new Error('Paean credentials not found. Run paean login for the publishing account.')
  const api = makeClient(token)
  if (values.list) {
    const { data } = await api.json('/square/mine')
    if (!Array.isArray(data)) throw new Error('Invalid response from /square/mine')
    return { action: 'list', apps: data.filter(app => app.isOwner === true).map(app => ({
      hashKey: app.hashKey, title: app.title, url: 'https://www.8x.gg/apps/' + app.hashKey,
    })) }
  }

  const route = ref.hash ? '/square/apps/' + ref.hash : '/square/apps/by-handle/' + ref.handle
  const { data: app } = await api.json(route)
  if (!app || app.isOwner !== true) throw new Error('Use the Paean account that published this work. Only its owner can check it out for editing.')
  if (typeof app.hashKey !== 'string' || !hashPattern.test(app.hashKey) ||
      typeof app.workspaceHashKey !== 'string' || !hashPattern.test(app.workspaceHashKey) ||
      (ref.hash && app.hashKey !== ref.hash) || (ref.handle && app.publishedSiteHandle !== ref.handle)) {
    throw new Error('Cannot verify the original Square app and its source workspace.')
  }

  const dir = path.resolve(values.dir ?? (boundTo(process.cwd(), app) ? '.' : 'paean-edit-' + app.hashKey))
  const action = destinationState(dir, app)
  const result = {
    squareAppHashKey: app.hashKey, workspaceHashKey: app.workspaceHashKey, title: app.title,
    url: 'https://www.8x.gg/apps/' + app.hashKey, targetDir: dir,
  }
  if (values['dry-run']) return { action: 'dry-run', wouldResume: action === 'resume', writesLocalFiles: false, ...result }
  if (action === 'resume') return { action, ...result }

  const ws = '/v2/workspace/' + app.workspaceHashKey
  const history = await api.json(ws + '/artifacts?kind=published-site&limit=500')
  if (history.workspaceHashKey !== app.workspaceHashKey || !Array.isArray(history.items)) {
    throw new Error('Invalid publish history for the source workspace.')
  }
  const artifact = findEditArtifact(history.items, app.publishedSiteHandle)
  const editLayout = normalizeEditLayout(artifact?.metadata)
  mkdirSync(path.dirname(dir), { recursive: true })
  const stage = mkdtempSync(path.join(path.dirname(dir), '.paean-edit-'))
  try {
    const count = await download(api, ws, app, stage)
    const metadata = listingMetadata(app)
    const manifestFile = path.join(stage, 'clide.json')
    let originalManifest
    if (lstatSync(manifestFile, { throwIfNoEntry: false })) {
      originalManifest = JSON.parse(readFileSync(manifestFile, 'utf8'))
    } else {
      writeJson(manifestFile, { schemaVersion: 1, ...metadata })
    }
    const stateDir = path.join(stage, '.clide')
    mkdirSync(stateDir)
    writeJson(path.join(stateDir, 'publish.json'), {
      mode: 'square', workspaceOrigin: 'edit', squareAppHashKey: app.hashKey, workspaceHashKey: app.workspaceHashKey,
      handle: app.publishedSiteHandle, url: result.url, shareUrl: result.url, playUrl: app.playUrl,
      editMetadata: listingMetadata(originalManifest ?? app),
      editArtifactId: Number.isSafeInteger(artifact?.id) && artifact.id > 0 ? artifact.id : undefined,
      editLayout, publishDir: editLayout?.pathPrefix || '.',
    })
    // Rename only a complete tree. A concurrent checkout with files prevents
    // replacement on both POSIX and Windows.
    if (destinationState(dir, app) === 'resume') return { action: 'resume', ...result }
    renameSync(stage, dir)
    return { action: 'checkout', ...result, fileCount: count, editLayout }
  } finally {
    rmSync(stage, { recursive: true, force: true })
  }
}

run().then(result => {
  if (result) console.log(JSON.stringify(result, null, 2))
}).catch(error => {
  console.error(error.message)
  process.exitCode = 1
})
