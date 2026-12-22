/**
 * Does something for one key at a time. A call that comes in the middle may
 * know of something newer, so it waits for a run that starts afterwards, and
 * shares that one with everyone else who waits.
 */
export function inTurns(work: (key: string) => Promise<void>) {
  const running = new Map<string, Promise<void>>()
  const waiting = new Map<string, Promise<void>>()

  function run(key: string) {
    const now = work(key).finally(() => running.delete(key))
    running.set(key, now)
    return now
  }

  return (key: string): Promise<void> => {
    const shared = waiting.get(key)
    if (shared) return shared
    const now = running.get(key)
    if (!now) return run(key)
    const next = now
      // Whoever started that run hears about its failure.
      .catch(() => {})
      .then(() => {
        waiting.delete(key)
        return run(key)
      })
    waiting.set(key, next)
    return next
  }
}
