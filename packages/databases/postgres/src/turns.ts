/**
 * Lets up to `most` tasks run side by side, or one alone once the others end.
 * Tasks start in order, so one that waits to run alone always gets its turn.
 */
export function createTurns(most: number) {
  const waiting: { alone: boolean; start: () => void }[] = []
  let running = 0
  let alone = false

  function startNext() {
    while (waiting.length && !alone && running < most) {
      if (waiting[0].alone && running) return
      const next = waiting.shift()!
      running++
      alone = next.alone
      next.start()
    }
  }

  return async function takeTurn<Result>(
    needsAlone: boolean,
    task: () => Promise<Result>
  ) {
    await new Promise<void>((start) => {
      waiting.push({ alone: needsAlone, start })
      startNext()
    })
    try {
      return await task()
    } finally {
      running--
      if (needsAlone) alone = false
      startNext()
    }
  }
}
