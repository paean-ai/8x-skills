import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../claude-code/', import.meta.url))
const asset = '11111111-1111-4111-8111-111111111111'
const commands = [
  ['paean-publish/scripts/publish.mjs', '--hosting-only', '--dir', 'dist', '--handle', 'fixture', '--yes'],
  ['paean-remix/scripts/remix.mjs', 'fixture', '--dry-run'],
  ['paean-edit/scripts/edit.mjs', '--list'],
  ['paean-sessions/scripts/sessions.mjs', 'list'],
  ['paean-publish/scripts/sessions.mjs', 'status', '--asset', asset],
  ['paean-wishes/scripts/wishes.mjs', 'pull', '--mine'],
]

function jwt(id) {
  const part = value => Buffer.from(JSON.stringify(value)).toString('base64url')
  return [part({ alg: 'HS256' }), part({ id }), 'fixture'].join('.')
}

function fixture(t) {
  const dir = mkdtempSync(path.join(tmpdir(), 'skill-accounts-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const cwd = path.join(dir, 'project')
  const home = path.join(dir, 'home')
  const preload = path.join(dir, 'check-credential.cjs')
  const write = (file, text) => {
    mkdirSync(path.dirname(file), { recursive: true })
    writeFileSync(file, text)
  }
  write(path.join(cwd, 'dist/index.html'), '<!doctype html><title>Fixture</title>')
  // Check the headers where the real command uses them, then stop before any HTTP.
  write(preload, `globalThis.fetch = async (url, options) => {
    const authorization = new Headers(options.headers).get('authorization')
    process.exit(authorization === 'Bearer ' + process.env.EXPECTED_CREDENTIAL ? 73 : 74)
  }`)
  const env = { HOME: home, USERPROFILE: home, PATH: process.env.PATH, PAEAN_API_BASE: 'https://example.invalid' }
  if (process.env.SystemRoot) env.SystemRoot = process.env.SystemRoot
  function run(command, expected, errorPattern = /paean login/) {
    const [script, ...args] = command
    const result = spawnSync(process.execPath, ['--require', preload, path.join(root, script), ...args], {
      cwd, env: { ...env, EXPECTED_CREDENTIAL: expected || '' }, encoding: 'utf8', timeout: 10_000,
    })
    assert.ifError(result.error)
    assert.doesNotMatch(result.stdout + result.stderr, /eyJ[\w-]+\.[\w-]+\.[\w-]+/)
    if (expected) assert.equal(result.status, 73, script + ': ' + result.stderr)
    else {
      assert.equal(result.status, 1, script)
      assert.match(result.stderr, errorPattern, script)
    }
  }
  return { home, dir, env, write, run }
}

test('each standalone skill follows the selected Paean file and preserves explicit overrides', t => {
  const f = fixture(t)
  const selected = path.join(f.home, '.paean/credentials.json')
  f.write(path.join(f.home, '.zero/credentials.json'), JSON.stringify({ token: jwt(1) }))
  f.write(selected, '{}')
  for (const command of commands) f.run(command, jwt(1))
  f.write(selected, JSON.stringify({ token: jwt(2) }))
  for (const command of commands) f.run(command, jwt(2))
  // paean use writes the new token to the same file. Each invocation re-reads it.
  f.write(selected, JSON.stringify({ token: jwt(3) }))
  for (const command of commands) f.run(command, jwt(3))
  f.env.ZERO_CONFIG_DIR = path.join(f.dir, 'custom-zero')
  f.write(path.join(f.env.ZERO_CONFIG_DIR, 'credentials.json'), JSON.stringify({ apiKey: 'opaque-key' }))
  for (const command of commands) f.run(command, 'opaque-key')
  f.env.PAEAN_CREDENTIALS_FILE = path.join(f.dir, 'override.json')
  for (const contents of [undefined, '{}', '{']) {
    if (contents !== undefined) f.write(f.env.PAEAN_CREDENTIALS_FILE, contents)
    for (const command of commands) f.run(command, null, /PAEAN_CREDENTIALS_FILE/)
  }
  f.write(f.env.PAEAN_CREDENTIALS_FILE, JSON.stringify({ authToken: 'Bearer ' + jwt(4) }))
  for (const command of commands) f.run(command, jwt(4))
  f.write(f.env.PAEAN_CREDENTIALS_FILE, '{}')
  f.env.PAEAN_AUTH_TOKEN = jwt(5)
  for (const command of commands) f.run(command, jwt(5))
})

test('missing login errors name the account CLI without invoking the API', t => {
  const f = fixture(t)
  for (const command of commands) f.run(command)
})
