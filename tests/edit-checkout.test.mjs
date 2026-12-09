import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import {
  existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync,
} from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const script = fileURLToPath(new URL('../codex/paean-edit/scripts/edit.mjs', import.meta.url))
const app = {
  hashKey: 'SquareWork123', workspaceHashKey: 'Workspace456', publishedSiteHandle: 'my-play-site',
  title: 'Garden Walk', summary: 'Explore a garden', category: 'game', tags: ['garden'],
  desktopOnly: true, isOwner: true, unlocked: true, remixOfHashKey: 'EarlierWork789',
  playUrl: 'https://my-play-site.clide.app/',
  access: { model: 'free', price: null, standalone: 'allow', products: [] },
}
const files = {
  'web/main.html': Buffer.from('<!doctype html><title>Garden Walk</title>'),
  'web/assets/湖 #1.bin': Buffer.from([0, 255, 128, 13, 10, 0]),
  'src/garden.ts': Buffer.from('export const flowers = 12\n'),
  '.clideignore': Buffer.from('src/\n'),
  'clide.json': Buffer.from(JSON.stringify({
    title: app.title, remix: { parent: app.remixOfHashKey, parents: [{ hashKey: app.remixOfHashKey }] },
  })),
}
const ownerWork = '/square/apps/' + app.hashKey
const byHandle = '/square/apps/by-handle/' + app.publishedSiteHandle
const workspace = '/v2/workspace/' + app.workspaceHashKey

// Installed in the CLI subprocess before its entry point. Every request is handled
// in memory and recorded, including unexpected routes, without opening a socket.
function installFetch() {
  const fs = require('node:fs')
  const config = JSON.parse(process.env.API_FIXTURE)
  const work = '/square/apps/' + config.app.hashKey
  const ws = '/v2/workspace/' + config.app.workspaceHashKey
  let reads = 0
  globalThis.fetch = async (input, options) => {
    const request = new Request(input, options)
    const url = new URL(request.url)
    const route = url.pathname
    const authorization = request.headers.get('authorization')
    const authenticated = authorization === 'Bearer fixture-token'
    fs.appendFileSync(config.log, JSON.stringify({ method: request.method, route, search: url.search, authenticated }) + '\n')
    if (request.method !== 'GET' || url.origin !== 'https://fixture.invalid') throw Error('Unexpected request ' + request.url)
    const respond = (body, status = 200) => Response.json(body, { status })
    if (route === work && !authorization) {
      return respond({ success: true, data: { ...config.app, isOwner: false, workspaceHashKey: undefined } })
    }
    if (!authenticated) return respond({ success: false, error: 'Authentication required' }, 401)
    const listing = config.scenario === 'not-owner'
      ? { ...config.app, isOwner: false, workspaceHashKey: undefined } : config.app
    if (route === '/square/mine') return respond({ success: true, data: [listing], count: 1 })
    if (route === work || route === '/square/apps/by-handle/' + config.app.publishedSiteHandle) {
      return respond({ success: true, data: listing })
    }
    if (route === ws + '/artifacts' && url.searchParams.get('kind') === 'published-site' && url.searchParams.get('limit') === '500') {
      return respond({ success: true, workspaceHashKey: config.app.workspaceHashKey, items: config.artifacts })
    }
    if (route === ws + '/files' && url.searchParams.get('limit') === '5000') {
      reads++
      const entries = Object.entries(config.files).map(([path, base64], index) => ({
        path, size: Buffer.from(base64, 'base64').length, updatedAt: '2026-01-01T00:00:00Z',
        generation: String(100 + index + (config.scenario === 'remote-change' && reads > 1 && index === 0 ? 10 : 0)),
      }))
      return respond({ success: true, workspaceHashKey: config.app.workspaceHashKey, entries, truncated: config.scenario === 'truncated' })
    }
    if (route === ws + '/file/raw') {
      const file = url.searchParams.get('path')
      if (!Object.hasOwn(config.files, file)) return respond({ success: false, error: 'missing file' }, 404)
      if (file === 'src/garden.ts' && config.scenario === 'raw-error') {
        return respond({ success: false, error: 'storage unavailable' }, 503)
      }
      const bytes = Buffer.from(config.files[file], 'base64')
      return new Response(file === 'src/garden.ts' && config.scenario === 'wrong-size' ? bytes.subarray(1) : bytes)
    }
    throw Error('Unexpected mock route ' + url.pathname + url.search)
  }
}

function fixture(t, scenario) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'paean-edit-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const dir = path.join(root, 'work')
  const mock = path.join(root, 'mock.cjs')
  const log = path.join(root, 'requests.jsonl')
  writeFileSync(mock, '(' + installFetch.toString() + ')()')
  const layout = { pathPrefix: 'web', indexFile: 'main.html' }
  const config = {
    log, app, scenario,
    files: Object.fromEntries(Object.entries(files).map(([key, bytes]) => [key, bytes.toString('base64')])),
    artifacts: [
      { kind: 'published-site', refHashKey: 'other-handle', metadata: { target: 'clide', pathPrefix: 'other', indexFile: 'index.html' } },
      { kind: 'published-site', refHashKey: app.publishedSiteHandle, metadata: { target: 'clide', ...layout } },
    ],
  }
  function run(...args) {
    writeFileSync(log, '')
    const result = spawnSync(process.execPath, ['--require', mock, script, ...args], {
      cwd: root,
      env: {
        PATH: process.env.PATH, HOME: root, USERPROFILE: root,
        PAEAN_API_BASE: 'https://fixture.invalid', PAEAN_AUTH_TOKEN: 'fixture-token', API_FIXTURE: JSON.stringify(config),
      },
      encoding: 'utf8', timeout: 10_000,
    })
    assert.ifError(result.error)
    const requests = readFileSync(log, 'utf8').trim().split('\n').filter(Boolean).map(line => JSON.parse(line))
    assert.ok(requests.every(r => r.method === 'GET'), JSON.stringify(requests))
    return { ...result, requests }
  }
  return { dir, layout, run, checkout: () => run(app.hashKey, '--dir', dir) }
}

test('lists the selected account’s works through the owner endpoint', t => {
  const f = fixture(t)
  const r = f.run('--list')
  assert.equal(r.status, 0, r.stderr)
  assert.match(r.stdout, /Garden Walk/)
  assert.match(r.stdout, /SquareWork123/)
  assert.deepEqual(r.requests.map(req => [req.route, req.authenticated]), [['/square/mine', true]])
  assert.equal(existsSync(f.dir), false)
})

test('a Square link previews an edit without downloading files or creating the destination', t => {
  const f = fixture(t)
  const r = f.run('https://www.8x.gg/apps/' + app.hashKey, '--dry-run', '--dir', f.dir)
  assert.equal(r.status, 0, r.stderr)
  assert.ok(r.requests.some(req => req.route === ownerWork && req.authenticated))
  assert.ok(!r.requests.some(req => req.route.endsWith('/raw')))
  assert.equal(existsSync(f.dir), false)
})

test('pulls the full owner workspace and binds it to the same Square work and custom entry', t => {
  const f = fixture(t)
  const r = f.run(app.playUrl, '--dir', f.dir)
  assert.equal(r.status, 0, r.stderr)
  assert.ok(r.requests.some(req => req.route === byHandle && req.authenticated))
  assert.ok(r.requests.filter(req => req.route.startsWith(workspace)).every(req => req.authenticated))
  assert.ok(r.requests.filter(req => req.route === workspace + '/files').length >= 2)
  const fetched = r.requests.filter(req => req.route === workspace + '/file/raw')
  assert.deepEqual(fetched.map(req => new URLSearchParams(req.search).get('path')).sort(), Object.keys(files).sort())
  for (const [name, bytes] of Object.entries(files)) assert.deepEqual(readFileSync(path.join(f.dir, name)), bytes)
  const state = JSON.parse(readFileSync(path.join(f.dir, '.clide/publish.json'), 'utf8'))
  assert.equal(state.workspaceHashKey, app.workspaceHashKey)
  assert.equal(state.squareAppHashKey, app.hashKey)
  assert.equal(state.handle, app.publishedSiteHandle)
  assert.equal(state.mode, 'square')
  assert.equal(state.workspaceOrigin, 'edit')
  assert.deepEqual(state.editLayout, f.layout)
  assert.equal(existsSync(path.join(f.dir, '.remix-sources')), false)

  writeFileSync(path.join(f.dir, 'src/garden.ts'), 'local edit')
  const resumed = f.checkout()
  assert.equal(resumed.status, 0, resumed.stderr)
  assert.match(resumed.stdout, /"action"\s*:\s*"resume"/)
  assert.equal(readFileSync(path.join(f.dir, 'src/garden.ts'), 'utf8'), 'local edit')
  assert.ok(!resumed.requests.some(req => req.route.endsWith('/raw')))
})

test('a buyer cannot download the publisher workspace', t => {
  const f = fixture(t, 'not-owner')
  const r = f.checkout()
  assert.notEqual(r.status, 0)
  assert.ok(r.requests.some(req => req.route === ownerWork && req.authenticated))
  assert.ok(!r.requests.some(req => req.route.startsWith('/v2/workspace')))
  assert.equal(existsSync(f.dir), false)
})

test('preserves an existing, unbound local project', t => {
  const f = fixture(t)
  mkdirSync(f.dir)
  writeFileSync(path.join(f.dir, 'local.txt'), 'original')
  assert.notEqual(f.checkout().status, 0)
  assert.deepEqual(readdirSync(f.dir), ['local.txt'])
  assert.equal(readFileSync(path.join(f.dir, 'local.txt'), 'utf8'), 'original')
})

for (const scenario of ['raw-error', 'wrong-size', 'remote-change', 'truncated']) {
  test('leaves no partial checkout after ' + scenario, t => {
    const f = fixture(t, scenario)
    const r = f.checkout()
    assert.notEqual(r.status, 0)
    assert.ok(r.requests.some(req => req.route === workspace + '/files'))
    assert.equal(existsSync(f.dir), false)
    assert.deepEqual(readdirSync(path.dirname(f.dir)).sort(), ['mock.cjs', 'requests.jsonl'])
  })
}
