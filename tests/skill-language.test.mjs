import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const han = /\p{Script=Han}/u

function markdownFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const name = path.join(dir, entry.name)
    if (entry.isDirectory()) return markdownFiles(name)
    return entry.name.endsWith('.md') ? [name] : []
  })
}

test('skill instructions and reference prose use English, with localized examples in code spans or blocks', () => {
  const issues = []
  for (const dir of ['claude-code', 'codex', 'cursor', 'gemini', 'zero', 'redskill']) {
    for (const file of markdownFiles(path.join(root, dir))) {
      let fence = ''
      const lines = readFileSync(file, 'utf8').split('\n')
      for (const [index, line] of lines.entries()) {
        const marker = line.match(/^\s*(`{3,}|~{3,})/)
        if (marker) {
          if (!fence) fence = marker[1]
          else if (marker[1].startsWith(fence)) fence = ''
          continue
        }
        if (fence) continue
        const prose = line.replace(/(`+)(.+?)\1/g, '').replace(/\]\([^)]*\)/g, ']')
        if (han.test(prose)) issues.push(`${path.relative(root, file)}:${index + 1}`)
      }
    }
  }
  assert.deepEqual(issues, [])
})

test('all work-score criteria use English', () => {
  const rubric = readFileSync(path.join(root, 'claude-code/paean-work-score/reference/rubric.json'), 'utf8')
  assert.doesNotMatch(rubric, han)
})
