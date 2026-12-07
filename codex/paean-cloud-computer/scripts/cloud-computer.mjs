#!/usr/bin/env node
/** Portable Paean cloud computer client. No cloud-provider credentials needed. */
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

export const REGIONS = Object.freeze({ hongkong: 'https://pc.paean.ai', beijing: 'https://cc.paean.ai', singapore: 'https://sg.paean.ai' });
const API = 'https://api.paean.ai';
const ws = /^ws-[a-f0-9]{32}$/;
const run = /^cr-[a-f0-9]{32}$/;
function fileToken(file) {
  let value;
  try { value = JSON.parse(readFileSync(file, 'utf8')); } catch { throw new Error('Paean credential file is unreadable.'); }
  const token = value?.token || value?.apiKey || value?.paean_token;
  if (typeof token === 'string' && token.trim()) return token.trim();
  throw new Error('Paean credential file has no token. Run paean login.');
}
function source(env, home) {
  for (const name of ['PAEAN_AUTH_TOKEN', 'PAEAN_API_KEY']) {
    if (env[name] !== undefined) {
      if (!env[name].trim()) throw new Error(`${name} is empty; refusing to switch identities.`);
      return { token: env[name].trim() };
    }
  }
  const files = env.PAEAN_CREDENTIALS_FILE ? [env.PAEAN_CREDENTIALS_FILE] : [path.join(home, '.paean/credentials.json'), path.join(home, '.zero/credentials.json')];
  for (const file of files) {
    if (!existsSync(file)) { if (env.PAEAN_CREDENTIALS_FILE) throw new Error('Explicit credential file not found.'); continue; }
    return { file, token: fileToken(file) };
  }
  throw new Error('Run paean login or securely configure PAEAN_AUTH_TOKEN.');
}
export function credentials(env = process.env, home = homedir()) {
  return source(env, home).token;
}

const exec = promisify(execFile);
function claims(token) {
  const parts = token.split('.');
  if (parts.length !== 3 || !parts.every(part => /^[A-Za-z0-9_-]+$/.test(part))) return null;
  try {
    const header = JSON.parse(Buffer.from(parts[0], 'base64url'));
    if (typeof header?.alg !== 'string' || !header.alg || header.alg.toLowerCase() === 'none') return null;
    return JSON.parse(Buffer.from(parts[1], 'base64url'));
  } catch { return null; }
}
function refreshWithCli(selector, env) {
  // Windows npm installs a .cmd shim. Only the local hexadecimal selector is passed.
  return exec('paean', ['refresh', selector], { env, shell: process.platform === 'win32', windowsHide: true, timeout: 25000 });
}
export async function requestCredential(env = process.env, home = homedir(), refresh = refreshWithCli) {
  const { file, token } = source(env, home);
  const old = claims(token);
  if (!file || !Number.isSafeInteger(old?.id) || old.id <= 0 || !Number.isFinite(old.exp)) return token;
  const remaining = old.exp * 1000 - Date.now();
  if (remaining <= 0) throw new Error('Paean login expired. Run paean login.');
  if (remaining > 300000) return token;
  const selector = createHash('sha256').update(token).digest('hex').slice(0, 12);
  try { await refresh(selector, env); } catch {
    // With an unavailable manager or service a still-valid bearer can be used.
    // The cloud API judges it once, including any revocation.
  }
  const current = fileToken(file);
  const next = claims(current);
  if (next?.id !== old.id || !Number.isFinite(next.exp) || next.exp * 1000 <= Date.now()) {
    throw new Error('Paean account changed or expired during renewal. Check paean status before retrying.');
  }
  return current;
}
function id(value, pattern) { if (!pattern.test(value || '')) throw new Error('Invalid resource ID. Use the ID returned by list.'); return value; }
export function operation(group, command, options = {}) {
  const region = options.region || 'beijing';
  if (!Object.hasOwn(REGIONS, region)) throw new Error('Region must be beijing, hongkong or singapore.');
  if (group === 'personal') {
    const origin = REGIONS[region];
    if (command === 'list') return { origin, path: '/v1/workspaces', method: 'GET' };
    if (command === 'backups') return { origin, path: '/v1/workspace-backups', method: 'GET' };
    if (command === 'create') {
      if (options.backup && !/^wbk-[a-f0-9]{32}$/.test(options.backup)) throw new Error('Invalid backup ID.');
      return { origin, path: '/v1/workspaces', method: 'POST', body: { restore_backup_id: options.backup || '' } };
    }
    const resource = id(options.id, ws);
    if (command === 'get') return { origin, path: '/v1/workspaces/' + resource, method: 'GET' };
    if (['pause', 'resume', 'connect'].includes(command)) return { origin, path: `/v1/workspaces/${resource}/${command}`, method: 'POST' };
    if (command === 'delete') {
      if (!options.confirm) throw new Error('Deletion requires --confirm after user authorization. The server must complete private backup first.');
      return { origin, path: '/v1/workspaces/' + resource, method: 'DELETE' };
    }
  }
  if (group === 'tasks') {
    if (options.region && options.region !== 'beijing') throw new Error('Delegated tasks currently run in Beijing; personal computers are regional.');
    if (command === 'list') return { origin: API, path: '/cloud-computer/tasks', method: 'GET' };
    if (command === 'submit') {
      if (!options.prompt || options.prompt.length > 16000 || !options.prompt.trim()) throw new Error('A nonempty brief of at most 16000 characters is required.');
      if (!options.requestKey || options.requestKey.length > 128) throw new Error('Set --request-key once for this task; reuse it after an uncertain submission.');
      const timeout = Number(options.timeout || 3600);
      if (!Number.isInteger(timeout) || timeout < 60 || timeout > 10800) throw new Error('Timeout must be 60–10800 seconds.');
      const model = options.model || 'praxis-auto';
      if (!['praxis-auto','praxis-lite','praxis-flash','praxis-pro'].includes(model)) throw new Error('Invalid task model.');
      return { origin: API, path: '/cloud-computer/tasks', method: 'POST', body: { prompt: options.prompt, request_key: options.requestKey, timeout_seconds: timeout, model } };
    }
    const resource = id(options.id, run);
    if (['get','artifacts','cancel'].includes(command)) return { origin: API, path: '/cloud-computer/tasks/' + resource + (command === 'get' ? '' : '/' + command), method: command === 'cancel' ? 'POST' : 'GET' };
  }
  throw new Error('Unknown command. Run --help.');
}
export function client({ token, fetchImpl = fetch } = {}) {
  if (!token) throw new Error('Paean login required.');
  async function call(spec) {
    if (![API, ...Object.values(REGIONS)].includes(spec.origin) || !/^\/(v1\/workspaces(?:\/ws-[a-f0-9]{32}(?:\/(?:pause|resume|connect))?)?|v1\/workspace-backups|cloud-computer\/tasks(?:\/cr-[a-f0-9]{32}(?:\/(?:cancel|artifacts))?)?)$/.test(spec.path)) throw new Error('Refusing to send credentials to an unsupported endpoint.');
    const response = await fetchImpl(spec.origin + spec.path, { method: spec.method, redirect: 'error', signal: AbortSignal.timeout(120000), headers: { Authorization: 'Bearer ' + token, Origin: spec.origin, 'Content-Type': 'application/json' }, body: spec.body === undefined ? undefined : JSON.stringify(spec.body) });
    if (!response.ok) {
      const reason = response.status===401?'Paean rejected this credential. Run paean login for a managed account or replace the explicit credential.':response.status===402||response.status===403?'Check your account, cloud-computer subscription and credits.':response.status===409?'Operation conflicts with the current state. Read status before retrying.':'Request failed. Read status before retrying a mutation; reuse the same task request key.';
      throw new Error(`HTTP ${response.status}: ${reason}`);
    }
    return response.status === 204 ? { ok:true } : response.json();
  }
  return { call };
}
export function parse(argv) {
  const [group, command, ...rest] = argv; const options = {};
  const flags = { '--region':'region','--id':'id','--backup':'backup','--prompt-file':'promptFile','--request-key':'requestKey','--timeout':'timeout','--model':'model' };
  for (let i=0;i<rest.length;i++) {
    const flag=rest[i]; if(flag==='--confirm'){options.confirm=true;continue;}
    if(!flags[flag] || !rest[i+1] || rest[i+1].startsWith('--')) throw new Error('Unknown or incomplete option: '+flag);
    if(options[flags[flag]] !== undefined)throw new Error('Repeated option: '+flag);
    options[flags[flag]]=rest[++i];
  }
  if(options.promptFile)options.prompt=readFileSync(options.promptFile,'utf8');
  return {group,command,options};
}
const HELP = `Paean cloud computer — infrastructure for your Personal Agent
Node.js 18+; use paean login or a securely configured Paean token.

personal list|backups|create [--region beijing|hongkong|singapore] [--backup ID]
personal get|pause|resume|connect --id ws-… [--region …]
personal delete --id ws-… --region … --confirm

tasks list
tasks submit --prompt-file brief.md --request-key UNIQUE_STABLE_KEY [--timeout 3600] [--model praxis-auto]
tasks get|cancel|artifacts --id cr-…

Personal computers retain their environment across pause/resume. Deletion
creates a private backup first; inspect status until complete. Delegated tasks
use a separate Beijing computer; local files are NOT transferred automatically.
Cloud compute and model usage may cost credits. Private result/connection links
are sensitive; do not publish them. This CLI never prints the Paean credential.`;
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv.includes('--help') || process.argv.length===2) console.log(HELP);
    else {const {group,command,options}=parse(process.argv.slice(2)); const spec=operation(group,command,options); console.log(JSON.stringify(await client({token:await requestCredential()}).call(spec),null,2));}
  } catch(error) { console.error(error.message); process.exitCode=1; }
}
