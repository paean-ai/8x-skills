// Call beforeTick once per fixed simulation step, before the game consumes input.
export function createDirector({ reset, shots, finish }) {
  if (!Array.isArray(shots) || !shots.length ||
      shots.some(shot => !Number.isSafeInteger(shot?.ticks) || shot.ticks <= 0)) {
    throw new TypeError('Each performance needs at least one shot, with a positive integer tick count per shot')
  }

  function* play() {
    for (const shot of shots) {
      shot.enter?.()
      for (let tick = 0; tick < shot.ticks; tick++) {
        shot.drive?.(tick)
        yield
      }
    }
    // The game has consumed the final input by the time this step runs.
    finish?.()
  }

  let run
  return {
    replay() {
      reset()
      run = play()
    },
    beforeTick() {
      run?.next()
    },
  }
}
