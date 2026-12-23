import { z } from "zod"

const unitMs = { s: 1_000, m: 60_000, h: 3_600_000, d: 86_400_000 }
type WindowUnit = keyof typeof unitMs

/** A length of time in one unit. */
export const windowSchema = z
  .custom<`${number}${WindowUnit}`>(
    (value) => typeof value === "string" && /^[1-9]\d{0,5}[smhd]$/.test(value),
    'Expected a duration such as "30s", "15m", "1h" or "1d"'
  )
  .describe('How long attempts count, such as "30s", "15m", "1h" or "1d".')

/** How many attempts a window allows. Modules can use it for their own options. */
export const rateLimitSchema = z.strictObject({
  max: z.int().min(1).describe("Attempts allowed in each window."),
  window: windowSchema,
})
export type RateLimit = z.infer<typeof rateLimitSchema>

export const operationRateLimitSchema = rateLimitSchema
  .extend({
    by: z
      .enum(["caller", "ip"])
      .optional()
      .describe(
        'Who shares the limit. "caller" counts per signed-in user, or per IP address for an anonymous caller. "ip" always counts per IP address. Defaults to "caller".'
      ),
  })
  .describe(
    "How often one caller can send requests to the operation. Further requests get 429 RATE_LIMITED. In-process calls are not limited."
  )
export type OperationRateLimit = z.infer<typeof operationRateLimitSchema>

/** What a contract declares: a limit, or false to skip the app's default. */
export const declaredRateLimitSchema = z
  .union([operationRateLimitSchema, z.literal(false)])
  .describe(
    "How often one caller can send requests to the operation. Further requests get 429 RATE_LIMITED. In-process calls are not limited. Set false to skip the app's default limit. The app config can override it."
  )
export type DeclaredRateLimit = z.infer<typeof declaredRateLimitSchema>

export function windowMs(window: RateLimit["window"]) {
  const unit = window.slice(-1) as WindowUnit
  return Number(window.slice(0, -1)) * unitMs[unit]
}

/** Thrown when a caller is over a limit. The runner reports it as RATE_LIMITED. */
export class RateLimitError extends Error {
  constructor(
    /** Milliseconds until the limit allows another attempt. */
    readonly retryAfterMs: number
  ) {
    super("Too many requests. Try again later.")
    this.name = "RateLimitError"
  }
}

/**
 * The part of an address a limit counts by. One IPv6 customer usually holds a
 * whole /64 network, so its addresses share a limit.
 */
export function ipGroup(ip: string) {
  const address = ip.toLowerCase().split("%")[0]
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(address)
  if (mapped) return mapped[1]
  if (!address.includes(":")) return address
  const [head, tail] = address.split("::")
  const start = head ? head.split(":") : []
  const end = tail ? tail.split(":") : []
  const gap =
    tail === undefined ? 0 : Math.max(8 - start.length - end.length, 0)
  return [...start, ...Array<string>(gap).fill("0"), ...end]
    .slice(0, 4)
    .map((group) => group.replace(/^0+(?=.)/, ""))
    .join(":")
}
