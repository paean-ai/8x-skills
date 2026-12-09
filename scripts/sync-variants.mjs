#!/usr/bin/env node
/*
 * sync-variants.mjs — regenerate the Codex, Zero, Gemini and Cursor mirrors from
 * the canonical `claude-code/` tree.
 *
 * Scripts, reference files and assets are copied byte-for-byte (all variants
 * must never diverge there — tests run against `codex/`). Each SKILL.md is
 * derived from the claude-code one with the variant's packaging:
 *
 *   codex:  H1 gains " (Codex)"; a "Using this skill in Codex" blockquote is
 *           inserted after the first paragraph with current discovery guidance.
 *   zero:   description gains " Runs from Zero CLI."; H1 gains " (Zero CLI)";
 *           an "Installing in Zero CLI" blockquote is inserted the same way.
 *   gemini/cursor: client-specific H1 and a native discovery/invocation note.
 *
 * Run from the repo root:  node scripts/sync-variants.mjs [--check] [--skill NAME]
 * `--check` exits 1 when a mirror would change (for CI / paean-skills-update).
 */
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

// fileURLToPath, not `.pathname`: the raw pathname keeps percent-escapes (a repo
// checked out under a path with spaces) and, on Windows, a leading slash before
// the drive letter.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SRC = path.join(root, 'claude-code')
const check = process.argv.includes('--check')
const selectedIndex = process.argv.indexOf('--skill')
const selected = selectedIndex < 0 ? null : process.argv[selectedIndex + 1]
if (selectedIndex >= 0 && (!selected || !/^paean-[a-z0-9-]+$/.test(selected) || !existsSync(path.join(SRC, selected, 'SKILL.md')))) throw new Error('Unknown or missing --skill')
const VARIANTS = {
  codex: {
    h1: ' (Codex)',
    refreshQuote: true,
    marker: /^> \*\*Using this skill in Codex\.\*\*/,
    fallback: (skill) => [
      '> **Using this skill in Codex.** Install this directory under `~/.agents/skills/`',
      '> or the project\'s `.agents/skills/` for discovery. Existing clients that already load',
      '> `$CODEX_HOME/skills/` (default `~/.codex/skills/`) can update that directory in place.',
      `> You can also reference \`8x-skills/codex/${skill}/SKILL.md\` directly.`,
      '> Keep the bundled scripts and references beside this file; avoid duplicate installations.',
    ].join('\n'),
    description: (d) => d,
  },
  zero: {
    h1: ' (Zero CLI)',
    marker: /^> \*\*Installing in Zero CLI\.\*\*/,
    fallback: (skill) => [
      '> **Installing in Zero CLI.** Zero discovers skills from a `skills/` directory — project',
      '> `.zero/skills/` or global `~/.zero/skills/`. Copy this skill directory there:',
      `> \`mkdir -p ~/.zero/skills && cp -R <8x-skills>/zero/${skill} ~/.zero/skills/\`. Any scripts and`,
      '> reference files live next to this SKILL.md.',
    ].join('\n'),
    description: (d) => (d.endsWith(' Runs from Zero CLI.') ? d : d + ' Runs from Zero CLI.'),
  },
  gemini: {
    h1: ' (Gemini CLI)',
    refreshQuote: true,
    marker: /^> \*\*Using this skill in Gemini CLI\.\*\*/,
    fallback: (skill) => [
      '> **Using this skill in Gemini CLI.** Install this directory under `~/.gemini/skills/`',
      '> or the project\'s `.gemini/skills/`. A same-named skill in `.agents/skills/` takes',
      '> precedence within the same scope; update the copy your client actually discovers.',
      `> Ask Gemini to use \`${skill}\`; inspect \`gemini skills list\` or \`/skills list\`,`,
      '> and run `/skills reload` after an update. Keep scripts and references beside this file.',
      '> Resolve bundled paths from this skill directory; run commands in the project directory',
      '> when the workflow requires project files. Skill activation uses Gemini\'s normal consent UI.',
    ].join('\n'),
    description: (d) => d,
  },
  cursor: {
    h1: ' (Cursor)',
    refreshQuote: true,
    marker: /^> \*\*Using this skill in Cursor\.\*\*/,
    fallback: (skill) => [
      '> **Using this skill in Cursor.** Install this directory under `~/.cursor/skills/`',
      '> or the project\'s `.cursor/skills/`. Cursor also discovers `.agents/skills/` and',
      '> compatible Claude/Codex roots; avoid duplicate installations of the same skill.',
      `> Find it in Customize → Skills, or type \`/${skill}\` in Agent chat.`,
      '> Keep scripts and references beside this file and resolve their paths from this directory.',
      '> Run commands in the project directory when the workflow requires project files.',
      '> Local global skills are not automatically available to Cloud Agents; use project skills',
      '> or the user\'s chosen Cursor sync setup for remote work.',
    ].join('\n'),
    description: (d) => d,
  },
}

function existingBlockquote(file, marker) {
  if (!existsSync(file)) return null
  const lines = readFileSync(file, 'utf8').split('\n')
  const start = lines.findIndex((l) => marker.test(l))
  if (start < 0) return null
  let end = start
  while (end + 1 < lines.length && lines[end + 1].startsWith('>')) end++
  return lines.slice(start, end + 1).join('\n')
}

function transformSkill(md, variant, skill, prior) {
  const v = VARIANTS[variant]
  const lines = md.split('\n')
  // frontmatter description
  if (lines[0] === '---') {
    const close = lines.indexOf('---', 1)
    for (let i = 1; i < close; i++) {
      if (lines[i].startsWith('description: ')) lines[i] = 'description: ' + v.description(lines[i].slice('description: '.length))
    }
  }
  const h1 = lines.findIndex((l) => l.startsWith('# '))
  if (h1 < 0) throw new Error(`${skill}: SKILL.md has no H1`)
  if (!lines[h1].endsWith(v.h1)) {
    // "# Title — subtitle" → "# Title (Variant) — subtitle"
    const dash = lines[h1].indexOf(' — ')
    lines[h1] = dash > 0 ? lines[h1].slice(0, dash) + v.h1 + lines[h1].slice(dash) : lines[h1] + v.h1
  }
  // first paragraph after the H1 → insert blockquote after it
  let i = h1 + 1
  while (i < lines.length && lines[i].trim() === '') i++
  while (i < lines.length && lines[i].trim() !== '') i++
  const quote = (!v.refreshQuote && existingBlockquote(prior, v.marker)) || v.fallback(skill)
  lines.splice(i, 0, '', quote)
  return lines.join('\n')
}

let changed = 0
// A standalone editor and publisher must agree on the active account and the
// site's deployed entry point, even when only one of the skills is installed.
if ((!selected || selected === 'paean-edit') && existsSync(path.join(SRC, 'paean-edit', 'SKILL.md'))) {
  for (const name of ['paean-auth.mjs', 'edit-layout.mjs']) {
    const from = path.join(SRC, 'paean-publish', 'scripts', name)
    const to = path.join(SRC, 'paean-edit', 'scripts', name)
    if (existsSync(to) && readFileSync(to).equals(readFileSync(from))) continue
    changed++
    if (check) console.log('would update ' + path.relative(root, to))
    else cpSync(from, to)
  }
}
// Publish must also work when installed alone. Bundle the sessions helper from
// its canonical submission module before generating any client mirrors.
// The bundle CLI has additional offline-parser dependencies that publish does not need.
if (!selected || ['paean-publish','paean-sessions'].includes(selected)) {
  for (const name of ['submission','git-history','bundle-upload','multi-file','preparation','creation-index']) {
    const source = path.join(SRC,'paean-sessions/scripts',name+'.mjs')
    if (!existsSync(source)) continue
    const bundled = path.join(SRC,'paean-publish/scripts',(name==='submission'?'sessions':name)+'.mjs')
    if (!existsSync(bundled) || !readFileSync(bundled).equals(readFileSync(source))) {
      changed++
      if (check) console.log('would update '+path.relative(root,bundled))
      else { mkdirSync(path.dirname(bundled),{recursive:true}); cpSync(source,bundled) }
    }
  }
}
for (const skill of readdirSync(SRC).filter((d) => (!selected || d === selected) && statSync(path.join(SRC, d)).isDirectory())) {
  for (const variant of Object.keys(VARIANTS)) {
    const dst = path.join(root, variant, skill)
    if (!check) mkdirSync(dst, { recursive: true })
    for (const sub of ['scripts', 'reference', 'references', 'assets']) {
      const from = path.join(SRC, skill, sub)
      if (!existsSync(from)) continue
      const to = path.join(dst, sub)
      const before = snapshot(to)
      if (!check) { rmSync(to, { recursive: true, force: true }); cpSync(from, to, { recursive: true }) }
      if (before !== snapshot(from)) { changed++; if (check) console.log(`would update ${variant}/${skill}/${sub}`) }
    }
    const target = path.join(dst, 'SKILL.md')
    const next = transformSkill(readFileSync(path.join(SRC, skill, 'SKILL.md'), 'utf8'), variant, skill, target)
    const prev = existsSync(target) ? readFileSync(target, 'utf8') : ''
    if (prev !== next) {
      changed++
      if (check) console.log(`would update ${variant}/${skill}/SKILL.md`)
      else writeFileSync(target, next)
    }
  }
}

function snapshot(dir) {
  if (!existsSync(dir)) return ''
  const out = []
  const walk = (d) => {
    for (const name of readdirSync(d).sort()) {
      const p = path.join(d, name)
      if (statSync(p).isDirectory()) walk(p)
      else out.push(path.relative(dir, p) + ':' + readFileSync(p).toString('base64'))
    }
  }
  walk(dir)
  return out.join('\n')
}

if (check) {
  if (changed) { console.error(`${changed} mirror file(s) out of date — run node scripts/sync-variants.mjs`); process.exit(1) }
  console.log('mirrors in sync')
} else {
  console.log(`synced ${changed} file(s)/dir(s)`)
}
