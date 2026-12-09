import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { extractZip, listZip } from '../claude-code/paean-publish/scripts/zip.mjs'

const publisher = path.resolve(import.meta.dirname, '../claude-code/paean-publish/scripts/publish.mjs')
const editor = path.resolve(import.meta.dirname, '../claude-code/paean-edit/scripts/edit.mjs')
const square = 'square-original'
const workspace = 'workspace-original'
const handle = 'original123'
const detailRoute = '/square/apps/' + square
const artifactRoute = '/v2/workspace/' + workspace + '/artifacts?kind=published-site&limit=500'
const importRoute = '/v2/workspace/' + workspace + '/files/zip'
const binding = {
  mode: 'square', squareAppHashKey: square, workspaceHashKey: workspace, workspaceOrigin: 'edit', handle,
  editLayout: { pathPrefix: 'site', indexFile: 'start.html' },
  editMetadata: { title: 'Original', summary: 'The original game', category: 'custom', tags: ['arcade'], desktopOnly: false },
}

// This function runs in the CLI subprocess via --require. No socket or real account is used.
function installMock(config) {
  const fs = require('node:fs')
  globalThis.fetch = async (url, options) => {
    const request = new Request(url, options)
    const target = new URL(request.url)
    if (target.origin !== 'https://api.invalid') throw new Error('Unexpected request origin')
    const route = target.pathname + target.search
    const authorized = request.headers.get('Authorization') === 'Bearer fixture-token'
    const call = { method: request.method, route, authorized }
    if (route === config.importRoute) {
      const form = await request.formData()
      call.path = form.get('path')
      call.archive = Buffer.from(await form.get('archive').arrayBuffer()).toString('base64')
    } else if (route === '/square/publish') {
      call.payload = await request.json()
    }
    fs.appendFileSync(config.log, JSON.stringify(call) + '\n')

    const json = (body, status = 200) => Response.json(body, { status })
    const absent = () => json({ success: false, error: 'app not found' }, 404)
    if (request.method === 'GET' && route === config.detailRoute) {
      if (authorized) return json({ success: true, data: config.detail })
      if (request.headers.has('Authorization')) throw new Error('Invalid fixture credential')
      if (config.hidden) return absent()
      return json({ success: true, data: { hashKey: config.square, isOwner: false } })
    }
    if (!authorized) return json({ success: false, error: 'unauthorized' }, 401)
    if (request.method === 'GET' && route === config.detailRoute + '/access') {
      return config.access ? json({ success: true, ...config.access }) : absent()
    }
    if (request.method === 'GET' && route === config.artifactRoute) {
      const items = JSON.parse(fs.readFileSync(config.history, 'utf8'))
      return json({ success: true, items, workspaceHashKey: config.workspace })
    }
    const ws = '/v2/workspace/' + config.workspace
    if (config.files && request.method === 'GET' && route === ws + '/files?limit=5000') {
      const entries = Object.entries(config.files).map(([path, bytes]) => ({
        path, size: Buffer.from(bytes, 'base64').length, generation: '1',
      }))
      return json({ success: true, workspaceHashKey: config.workspace, entries, truncated: false })
    }
    if (config.files && request.method === 'GET' && target.pathname === ws + '/file/raw') {
      const file = config.files[target.searchParams.get('path')]
      return file === undefined ? absent() : new Response(Buffer.from(file, 'base64'))
    }
    if (request.method === 'POST' && route === config.importRoute) {
      return json({ success: true, fileCount: 2, totalBytes: 64, ...config.importResult })
    }
    if (request.method === 'POST' && route === '/square/publish') {
      const history = JSON.parse(fs.readFileSync(config.history, 'utf8'))
      if (history[0].id) {
        history.unshift({ ...history[0], id: history[0].id + 1 })
        fs.writeFileSync(config.history, JSON.stringify(history))
      }
      return json({ success: true, data: config.response })
    }
    return json({ success: false, error: 'unexpected route ' + route }, 400)
  }
}

function fixture(t, state = binding, overrides = {}) {
  const root = mkdtempSync(path.join(tmpdir(), 'paean-edit-publish-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const project = path.join(root, 'project')
  mkdirSync(path.join(project, 'site/assets'), { recursive: true })
  writeFileSync(path.join(project, 'site/start.html'), '<title>Fixture</title>')
  writeFileSync(path.join(project, 'site/assets/icon.png'), Buffer.from([0, 0x89, 0xff]))
  mkdirSync(path.join(project, '.clide'))
  const stateFile = path.join(project, '.clide/publish.json')
  if (state) writeFileSync(stateFile, JSON.stringify(state))
  const config = {
    square, workspace, detailRoute, importRoute, artifactRoute,
    log: path.join(root, 'requests.jsonl'),
    history: path.join(root, 'artifacts.json'),
    detail: { ...binding.editMetadata, hashKey: square, workspaceHashKey: workspace, isOwner: true, publishedSiteHandle: handle },
    artifact: { refHashKey: handle, kind: 'published-site', metadata: { pathPrefix: 'site/', indexFile: 'start.html', target: 'clide' } },
    response: { hashKey: square, publishedSiteHandle: handle, playUrl: 'https://' + handle + '.clide.app/', status: overrides.hidden ? 'unlisted' : 'listed' },
    ...overrides,
  }
  const preload = path.join(root, 'api.cjs')
  writeFileSync(preload, '(' + installMock.toString() + ')(' + JSON.stringify(config) + ')')
  writeFileSync(config.history, JSON.stringify([config.artifact]))
  function invoke(script, args, cwd) {
    writeFileSync(config.log, '')
    const env = {
      HOME: root, USERPROFILE: root, PATH: process.env.PATH,
      PAEAN_API_BASE: 'https://api.invalid', PAEAN_AUTH_TOKEN: 'fixture-token',
    }
    if (process.env.SystemRoot) env.SystemRoot = process.env.SystemRoot
    const child = spawnSync(process.execPath, ['--require', preload, script, ...args], {
      cwd, env, encoding: 'utf8', timeout: 10_000,
    })
    assert.ifError(child.error)
    const calls = readFileSync(config.log, 'utf8').split('\n').filter(Boolean).map(line => JSON.parse(line))
    return { ...child, calls }
  }
  const publishFrom = (cwd, ...args) => invoke(publisher, ['--yes', '--no-session', ...args], cwd)
  return {
    project, stateFile, root, publishFrom,
    run: (...args) => publishFrom(project, ...args),
    checkout: dir => invoke(editor, [square, '--dir', dir], root),
  }
}

test('an explicit update requires the matching local app and workspace before creating anything', t => {
  for (const state of [null, { ...binding, workspaceHashKey: undefined }, { ...binding, squareAppHashKey: 'other' }]) {
    const f = fixture(t, state)
    const run = f.run('--update', square, '--dir', 'site')
    assert.equal(run.status, 1)
    assert.match(run.stderr, /bind|saved|match|workspace|check.?out/i)
    assert.deepEqual(run.calls, [])
    assert.equal(existsSync(f.stateFile), Boolean(state))
  }
})

test('a non-owner or a workspace reassignment stops an ordinary edit publish before upload', t => {
  for (const detail of [
    { hashKey: square, workspaceHashKey: workspace, isOwner: false, publishedSiteHandle: handle },
    { hashKey: square, workspaceHashKey: 'other-workspace', isOwner: true, publishedSiteHandle: handle },
  ]) {
    const f = fixture(t, binding, { detail })
    const run = f.run('--dir', 'site')
    assert.equal(run.status, 1)
    assert.ok(run.calls.some(c => c.route === detailRoute && c.authorized), run.stderr)
    assert.ok(run.calls.every(c => c.method === 'GET'))
    assert.deepEqual(JSON.parse(readFileSync(f.stateFile)), binding)
  }
})

test('explicit and subsequent ordinary updates retain the listing, remote directory and custom entry', t => {
  const f = fixture(t, { ...binding, workspaceOrigin: undefined })
  let previousArchive
  for (const args of [['--update', square, '--dir', 'site'], []]) {
    const run = f.run(...args)
    assert.equal(run.status, 0, run.stderr)
    assert.ok(run.calls.some(c => c.route === detailRoute && c.authorized))
    assert.ok(run.calls.some(c => c.route === detailRoute && !c.authorized))
    assert.ok(run.calls.some(c => c.route === artifactRoute && c.authorized))
    const writes = run.calls.filter(c => c.method !== 'GET')
    assert.deepEqual(writes.map(c => [c.method, c.route, c.authorized]), [
      ['POST', importRoute, true], ['POST', '/square/publish', true],
    ])
    const [upload, publish] = writes
    assert.equal(upload.path, 'site')
    assert.deepEqual(listZip(Buffer.from(upload.archive, 'base64')).sort(), ['assets/icon.png', 'start.html'])
    assert.notEqual(upload.archive, previousArchive)
    previousArchive = upload.archive
    assert.equal(publish.payload.workspaceHashKey, workspace)
    assert.equal(publish.payload.pathPrefix, 'site')
    assert.equal(publish.payload.indexFile, 'start.html')
    assert.equal(publish.payload.visibility, 'public')
    for (const key of ['handle', 'remixOfHashKey', 'remixOfHashKeys', 'access', 'wishHashKey']) {
      assert.equal(publish.payload[key], undefined, key)
    }
    const saved = JSON.parse(readFileSync(f.stateFile))
    assert.equal(saved.squareAppHashKey, square)
    assert.equal(saved.workspaceHashKey, workspace)
    assert.equal(saved.workspaceOrigin, 'edit')
    assert.equal(saved.handle, handle)
    assert.equal(saved.url, 'https://www.8x.gg/apps/' + square)
    writeFileSync(path.join(f.project, 'site/start.html'), '<title>Updated twice</title>')
  }
})

test('the offline preview identifies the bound app, directory and custom entry without changing state', t => {
  const f = fixture(t)
  const run = f.run('--dry-run', '--update', square)
  assert.equal(run.status, 0, run.stderr)
  const report = JSON.parse(run.stdout)
  assert.equal(report.squareAppHashKey, square)
  assert.equal(report.workspaceHashKey, workspace)
  assert.equal(report.publishDir, 'site')
  assert.deepEqual(report.editLayout, binding.editLayout)
  assert.deepEqual(run.calls, [])
  assert.deepEqual(JSON.parse(readFileSync(f.stateFile)), binding)
})

test('an anonymous 404 with authenticated owner access preserves an unlisted work', t => {
  const f = fixture(t, binding, { hidden: true, access: { hashKey: square, viewer: 'owner' } })
  const run = f.run('--dir', 'site')
  assert.equal(run.status, 0, run.stderr)
  assert.ok(run.calls.some(c => c.route === detailRoute && !c.authorized))
  assert.ok(run.calls.some(c => c.route === detailRoute + '/access' && c.authorized))
  assert.equal(run.calls.find(c => c.route === '/square/publish').payload.visibility, 'unlisted')
})

test('a missing app or mismatched access identity cannot be republished after an anonymous 404', t => {
  for (const access of [null, { hashKey: 'another', viewer: 'owner' }, { hashKey: square, viewer: 'user' }]) {
    const f = fixture(t, binding, { hidden: true, access })
    const run = f.run('--dir', 'site')
    assert.equal(run.status, 1)
    assert.ok(run.calls.some(c => c.route === detailRoute + '/access' && c.authorized), run.stderr)
    assert.ok(run.calls.every(c => c.method === 'GET'))
  }
})

test('a publish response for another app cannot replace the local edit binding', t => {
  const f = fixture(t, binding, {
    response: { hashKey: 'other-app', publishedSiteHandle: handle, playUrl: 'https://' + handle + '.clide.app/' },
  })
  const run = f.run('--update', square, '--dir', 'site')
  assert.equal(run.status, 1)
  assert.equal(run.calls.at(-1)?.route, '/square/publish', run.stderr)
  assert.deepEqual(JSON.parse(readFileSync(f.stateFile)), binding)
})

test('a partial or misplaced import stops before releasing the site', t => {
  for (const importResult of [
    { fileCount: 1 }, { skipped: ['site/start.html'] }, { files: ['site/start.html', 'assets/icon.png'] },
  ]) {
    const f = fixture(t, binding, { importResult })
    const run = f.run('--dir', 'site')
    assert.equal(run.status, 1)
    assert.deepEqual(run.calls.filter(c => c.method !== 'GET').map(c => c.route), [importRoute])
    assert.deepEqual(JSON.parse(readFileSync(f.stateFile)), binding)
  }
})

test('two checkouts of an owned paid remix update the original once and reject the stale copy', t => {
  const parent = 'another-creators-work'
  const access = { model: 'paid', price: { amount: 100, currency: 'credits' }, standalone: 'demo', products: [] }
  const manifest = {
    ...binding.editMetadata, remix: { parent, parents: [{ hashKey: parent, role: 'gameplay' }] }, access,
  }
  const initial = '<main>Blue door</main>'
  const revised = '<main>Open the blue door</main>'
  const icon = Buffer.from([0, 0x89, 0xff])
  const f = fixture(t, null, {
    files: {
      'clide.json': Buffer.from(JSON.stringify(manifest)).toString('base64'),
      'site/start.html': Buffer.from(initial).toString('base64'),
      'site/assets/icon.png': icon.toString('base64'),
    },
    detail: {
      ...binding.editMetadata, hashKey: square, workspaceHashKey: workspace, publishedSiteHandle: handle,
      playUrl: 'https://' + handle + '.clide.app/', isOwner: true, remixOfHashKey: parent, access,
    },
    artifact: {
      id: 50, kind: 'published-site', refHashKey: handle,
      metadata: { target: 'clide', pathPrefix: 'site/', indexFile: 'start.html' },
    },
    response: { hashKey: square, publishedSiteHandle: handle, playUrl: 'https://' + handle + '.clide.app/', access },
  })
  const first = path.join(f.root, 'checkout-a')
  const stale = path.join(f.root, 'checkout-b')
  for (const dir of [first, stale]) {
    const checkout = f.checkout(dir)
    assert.equal(checkout.status, 0, checkout.stderr)
    assert.equal(JSON.parse(checkout.stdout).action, 'checkout')
    assert.ok(checkout.calls.every(c => c.method === 'GET'))
    assert.deepEqual(JSON.parse(readFileSync(path.join(dir, 'clide.json'))), manifest)
    assert.equal(readFileSync(path.join(dir, 'site/start.html'), 'utf8'), initial)
    assert.equal(JSON.parse(readFileSync(path.join(dir, '.clide/publish.json'))).editArtifactId, 50)
  }

  writeFileSync(path.join(first, 'site/start.html'), revised)
  const release = f.publishFrom(first)
  assert.equal(release.status, 0, release.stderr)
  const writes = release.calls.filter(c => c.method !== 'GET')
  assert.deepEqual(writes.map(c => c.route), [importRoute, '/square/publish'])
  const [upload, publish] = writes
  assert.equal(upload.path, 'site')
  const received = path.join(f.root, 'received-by-workspace')
  extractZip(Buffer.from(upload.archive, 'base64'), path.join(received, upload.path))
  assert.equal(readFileSync(path.join(received, 'site/start.html'), 'utf8'), revised)
  assert.deepEqual(readFileSync(path.join(received, 'site/assets/icon.png')), icon)
  assert.equal(publish.payload.workspaceHashKey, workspace)
  for (const key of ['handle', 'remixOfHashKey', 'remixOfHashKeys', 'access']) {
    assert.equal(publish.payload[key], undefined, key)
  }
  const saved = JSON.parse(readFileSync(path.join(first, '.clide/publish.json')))
  assert.equal(saved.squareAppHashKey, square)
  assert.equal(saved.handle, handle)
  assert.equal(saved.editArtifactId, 51)
  assert.deepEqual(saved.access, access)
  assert.deepEqual(JSON.parse(readFileSync(path.join(first, 'clide.json'))).remix, manifest.remix)

  writeFileSync(path.join(stale, 'site/start.html'), '<main>From the older copy</main>')
  const blocked = f.publishFrom(stale)
  assert.equal(blocked.status, 1)
  assert.ok(blocked.calls.some(c => c.route === artifactRoute), blocked.stderr)
  assert.ok(blocked.calls.every(c => c.method === 'GET'))
  assert.equal(JSON.parse(readFileSync(path.join(stale, '.clide/publish.json'))).editArtifactId, 50)
})
