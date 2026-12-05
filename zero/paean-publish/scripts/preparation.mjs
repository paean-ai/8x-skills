import { gunzipSync } from 'node:zlib';
import { creationLimits } from './creation-index.mjs';
const MAX = creationLimits.maxBytes;
function clean(v, depth = 0) {
  if (depth > 40) throw Error('JSON nesting exceeds 40 levels');
  if (typeof v === 'string') {
    if (/^\s*[\[{]/.test(v)) {
      let decoded;
      try { decoded = JSON.parse(v); } catch {}
      if (decoded && typeof decoded === 'object') return JSON.stringify(clean(decoded, depth + 1));
    }
    return v
    .replace(/-----BEGIN [^-]*PRIVATE KEY-----[\s\S]*?-----END [^-]*PRIVATE KEY-----/g, '[REDACTED PRIVATE KEY]')
    .replace(/\b(?:sk-[A-Za-z0-9_-]{16,}|gh[pousr]_[A-Za-z0-9]{20,}|AKIA[A-Z0-9]{16})\b/g, '[REDACTED]')
    .replace(/\bBearer\s+[A-Za-z0-9._~+\/-]+=*/gi, 'Bearer [REDACTED]')
    .replace(/((?:api[_-]?key|access[_-]?token|refresh[_-]?token|password|secret)["']?\s*[=:]\s*["']?)[^\s"',;}]+/gi, '$1[REDACTED]');
  }
  if (Array.isArray(v)) return v.map(x => clean(x, depth + 1));
  if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v).sort().map(k => [k, /^(authorization|cookie|set-cookie|api[_-]?key|access[_-]?token|refresh[_-]?token|password|secret|credentials|private[_-]?key)$/i.test(k) ? '[REDACTED]' : clean(v[k], depth + 1)]));
  return v;
}

export function prepareText(input) {
  if (input.length > 5 * 1024 * 1024) throw Error("Script exceeds 5 MB");
  const text = new TextDecoder("utf-8", { fatal: true }).decode(input);
  if (text.includes("\0")) throw Error("Scripts must be UTF-8 text");
  const bytes = Buffer.from(clean(text));
  if (bytes.length > 5 * 1024 * 1024) throw Error("Prepared script exceeds 5 MB");
  return bytes;
}

export function prepare(input) {
  if (input.length > MAX) throw Error('Session exceeds 64 MiB');
  const bytes = input[0] === 0x1f && input[1] === 0x8b ? gunzipSync(input, { maxOutputLength: MAX }) : input;
  const lines = new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^\uFEFF/, '').split(/\r?\n/).filter(l => l.trim());
  if (!lines.length || lines.length > 1000000) throw Error('Expected 1–1000000 JSON records');
  const records = lines.map((line, i) => {
    if (Buffer.byteLength(line) > creationLimits.maxRecordBytes) throw Error(`Record ${i + 1} exceeds 16 MiB`);
    const value = JSON.parse(line);
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error(`Record ${i + 1} must be an object`);
    const prepared = JSON.stringify(clean(value));
    if (Buffer.byteLength(prepared) > creationLimits.maxRecordBytes) throw Error(`Prepared record ${i + 1} exceeds 16 MiB`);
    return prepared;
  });
  const output = Buffer.from(records.join('\n') + '\n');
  if (output.length > MAX) throw Error('Prepared session exceeds 64 MiB');
  return output;
}
