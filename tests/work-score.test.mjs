import assert from 'node:assert/strict'
import test from 'node:test'
import { score, template } from '../codex/paean-work-score/scripts/score.mjs'

function reviewAt(points) {
  const review = Object.assign(template(), {work:'Demo',revision:'v2'})
  for (const marks of Object.values(review.dimensions)) for (const mark of marks) Object.assign(mark,{points,evidence:'fixture measurement'})
  return review
}

test('ten signed dimensions reach both editorial endpoints and neutral exactly', () => {
  for (const [points,row,total] of [[-.2,'-1.0','-10.0'],[0,'0.0','0.0'],[.2,'+1.0','+10.0']]) {
    const report=score(reviewAt(points))
    assert.equal(report.total,total)
    assert.equal(report.dimensions.length,10)
    assert.ok(report.dimensions.every(d=>d.score===row && d.findings.length===5))
  }
  const mixed=reviewAt(0)
  mixed.dimensions.history[0].points=-.2
  mixed.dimensions.depth[1].points=.1
  assert.equal(score(mixed).total,'-0.1')
})
test('incomplete, unsupported or unevidenced marks do not produce a score', () => {
  assert.throws(()=>score(template()))
  for (const mark of [{points:0,evidence:''},{points:.3,evidence:'example'},{points:.05,evidence:'example'}]) {
    const review=reviewAt(0); review.dimensions.depth[0]=mark
    assert.throws(()=>score(review),/depth check 1/)
  }
  const review=reviewAt(0); delete review.dimensions.history
  assert.throws(()=>score(review),/ten dimensions/)
})
