import { Def9Error } from "@def9/core"

/** The waits between tries, which outlast a restart or a deploy of the app. */
const waitsMs = [500, 1_500, 4_000]

/**
 * Whether the request may not have been answered yet. An error the app itself
 * reports is its answer, so sending the request again would only repeat it.
 */
function isUnanswered({ code, kind }: Def9Error) {
  return (
    code === "NETWORK_ERROR" ||
    code === "REQUEST_IN_PROGRESS" ||
    // A proxy that couldn't reach the app.
    (code === "INVALID_RESPONSE" && kind === "unavailable")
  )
}

function pause(ms: number, signal: AbortSignal | undefined) {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason)
    function stop() {
      clearTimeout(timer)
      reject(signal?.reason)
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", stop)
      resolve()
    }, ms)
    signal?.addEventListener("abort", stop, { once: true })
  })
}

/** Sends a request that is safe to repeat until it gets an answer, up to 4 times. */
export async function untilAnswered<Result>(
  attempt: () => Promise<Result>,
  signal: AbortSignal | undefined
) {
  for (const waitMs of waitsMs) {
    try {
      return await attempt()
    } catch (error) {
      if (!(error instanceof Def9Error) || !isUnanswered(error)) throw error
      await pause(
        Math.max(waitMs, (error.retryAfterSeconds ?? 0) * 1000),
        signal
      )
    }
  }
  return attempt()
}
