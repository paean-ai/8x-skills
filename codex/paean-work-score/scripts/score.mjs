#!/usr/bin/env node
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const rubric = JSON.parse(readFileSync(new URL('../reference/rubric.json', import.meta.url), 'utf8'))

export function template() {
  return { work: '', revision: '', dimensions: Object.fromEntries(rubric.map(({ id, checks }) =>
    [id, checks.map(() => ({ points: null, evidence: '' }))])) }
}

function formatted(tenths) {
  return (tenths > 0 ? '+' : '') + (tenths / 10).toFixed(1)
}

export function score(review) {
  if (!review?.work?.trim() || !review.revision?.trim()) throw Error('Identify the work and revision')
  const dimensions = review.dimensions
  if (!dimensions || Object.keys(dimensions).length !== rubric.length) throw Error('Score all ten dimensions')
  let totalTenths = 0
  const rows = rubric.map(({ id, name, checks }) => {
    const marks = dimensions[id]
    if (!Array.isArray(marks) || marks.length !== checks.length) throw Error('Expected five checks for ' + id)
    let tenths = 0
    const findings = checks.map((criterion, i) => {
      const mark = marks[i]
      if (![-0.2, -0.1, 0, 0.1, 0.2].includes(mark?.points) || typeof mark.evidence !== 'string' || !mark.evidence.trim()) {
        throw Error(id + ' check ' + (i + 1) + ' requires -0.2 to +0.2 in tenths and an observation or evidence gap')
      }
      tenths += Math.round(10 * mark.points)
      return { criterion, points: mark.points, evidence: mark.evidence }
    })
    totalTenths += tenths
    return { id, name, score: formatted(tenths), findings }
  })
  return { work: review.work, revision: review.revision, total: formatted(totalTenths), dimensions: rows }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    const [file] = process.argv.slice(2)
    if (!file || process.argv.length !== 3) throw Error('Usage: score.mjs --template | review.json')
    console.log(JSON.stringify(file === '--template' ? template() : score(JSON.parse(readFileSync(file, 'utf8'))), null, 2))
  } catch (error) { console.error(error.message); process.exitCode = 1 }
}
