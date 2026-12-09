import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import path from 'node:path'

function normalizeApiBase(raw) {
  let base = String(raw || '').replace(/\/+$/, '')
  if (base.endsWith('/zero')) base = base.slice(0, -'/zero'.length)
  return base || 'https://api.paean.ai'
}

// Resolve the Paean API base. PAEAN_API_BASE is an explicit override and is
// always honoured. ZERO_API_BASE / ZERO_CLI_BASE_URL are accepted only when
// they actually point at the Paean API: ZERO_CLI_BASE_URL is commonly set to
// the LLM gateway (e.g. an Anthropic-compatible provider URL), which is NOT
// the Paean API — blindly using it would route every request at the wrong host.
export function resolveApiBase() {
  const paeanHost = /(^|\.)paean\.ai$/i
  for (const raw of [process.env.PAEAN_API_BASE, process.env.ZERO_API_BASE, process.env.ZERO_CLI_BASE_URL]) {
    if (!raw) continue
    if (raw === process.env.PAEAN_API_BASE || paeanHost.test(hostOf(raw))) return normalizeApiBase(raw)
  }
  return 'https://api.paean.ai'
}
function hostOf(base) {
  try { return new URL(base).hostname } catch { return String(base).split('/')[0] || '' }
}

function credentialFiles() {
  const files = []
  if (process.env.PAEAN_CREDENTIALS_FILE) return [process.env.PAEAN_CREDENTIALS_FILE]
  if (process.env.ZERO_CONFIG_DIR) files.push(path.join(process.env.ZERO_CONFIG_DIR, 'credentials.json'))
  files.push(path.join(homedir(), '.paean', 'credentials.json'))
  files.push(path.join(homedir(), '.zero', 'credentials.json'))
  return files
}

export function getPaeanToken() {
  const override = process.env.PAEAN_AUTH_TOKEN || process.env.PAEAN_API_KEY
  if (override) return override
  for (const file of credentialFiles()) {
    try {
      const credentials = JSON.parse(readFileSync(file, 'utf8'))
      for (const key of ['token', 'apiKey', 'paean_token', 'authToken', 'accessToken']) {
        const token = credentials?.[key]
        if (typeof token !== 'string') continue
        const value = token.trim().replace(/^Bearer\s+/i, '').trim()
        if (value) return value
      }
    } catch {
      // Try the next credential file.
    }
  }
  if (process.env.PAEAN_CREDENTIALS_FILE) throw new Error('Check PAEAN_CREDENTIALS_FILE. The selected file must contain a readable Paean credential.')
  return ''
}
