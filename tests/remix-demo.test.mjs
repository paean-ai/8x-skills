import assert from 'node:assert/strict'
import test from 'node:test'
import { createDirector } from '../codex/paean-remix-demo/reference/shot-director.mjs'

test('a cut plays on simulation ticks and finishes after the last input is consumed', () => {
  const events = []
  const director = createDirector({
    reset: () => events.push('reset'),
    shots: [
      { ticks: 2, enter: () => events.push('wide'), drive: tick => events.push(`guard ${tick}`) },
      { ticks: 1, enter: () => events.push('close'), drive: () => events.push('counter') },
    ],
    finish: () => events.push('end'),
  })
  director.beforeTick()
  assert.deepEqual(events, [])
  director.replay()
  for (let frame = 0; frame < 3; frame++) {
    director.beforeTick()
    events.push('simulate')
  }
  assert.deepEqual(events, ['reset', 'wide', 'guard 0', 'simulate', 'guard 1', 'simulate', 'close', 'counter', 'simulate'])
  director.beforeTick()
  director.beforeTick()
  assert.deepEqual(events.slice(-2), ['simulate', 'end'])
})

test('replay restarts from shot one both mid-cut and after the ending', () => {
  let events
  const director = createDirector({
    reset() { events = [] },
    shots: [{ ticks: 2, drive: tick => events.push(tick) }],
    finish() { events.push('end') },
  })
  director.replay()
  director.beforeTick()
  for (let run = 0; run < 2; run++) {
    director.replay()
    director.beforeTick()
    director.beforeTick()
    director.beforeTick()
    assert.deepEqual(events, [0, 1, 'end'])
  }
})
