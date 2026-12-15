import { createHash } from "node:crypto"

import type { AuthUser } from "../app/auth.ts"
import type { Logger } from "../app/logger.ts"
import {
  ipGroup,
  RateLimitError,
  windowMs,
  type DeclaredRateLimit,
  type OperationRateLimit,
  type RateLimit,
} from "./rules.ts"
import {
  memoryRateLimit,
  rateLimitStoreSchema,
  type RateLimitStore,
} from "./store.ts"

/** One counter an attempt adds to. */
export type RateLimitRule = RateLimit & {
  /** Names the counter within the module, such as `sign-in-email`. */
  name: string
  /** Who or what is counted. Stored only as a hash. */
  key: string | readonly string[]
  /** Clears the counter when the attempt succeeds, instead of taking one back. */
  clearOnSuccess?: boolean
}

export type ServiceRateLimit = {
  /**
   * Counts an attempt against each rule in order, before the work it guards.
   * Throws when one is over its limit, which the caller receives as
   * `429 RATE_LIMITED`. A refused attempt counts against no rule. Call
   * `succeeded()` on the result to count only failures.
   */
  attempt(
    rules: readonly RateLimitRule[]
  ): Promise<{ succeeded(): Promise<void> }>
}

type Overrides = Readonly<Record<string, OperationRateLimit | false>>

/** Applies an app's rate limits. The store opens on first use and is shared by every module. */
export function createRateLimiter({
  logger,
  enabled = true,
  default: fallback,
  operations = {},
  open = () => memoryRateLimit().open({ logger, database: undefined }),
}: {
  logger: Logger
  enabled?: boolean
  default?: OperationRateLimit
  operations?: Overrides
  open?: () => RateLimitStore | Promise<RateLimitStore>
}) {
  let opening: Promise<RateLimitStore> | undefined
  let warnedAboutIp = false

  function store() {
    return (opening ??= (async () => {
      const opened = await open()
      rateLimitStoreSchema.parse(opened)
      return opened
    })())
  }

  /** A broken store must not take the app down with it, so its errors allow the attempt. */
  async function withStore<Result>(
    use: (store: RateLimitStore) => Result | Promise<Result>
  ) {
    try {
      return await use(await store())
    } catch (err) {
      logger.error(
        "Def9: the rate limit store failed, so this request was not limited.",
        { err }
      )
      return undefined
    }
  }

  async function attempt(moduleId: string, rules: readonly RateLimitRule[]) {
    const counted: { key: string; ms: number; clear: boolean }[] = []
    const takeBack = () =>
      Promise.all(
        counted.map(({ key, ms }) =>
          withStore((store) => store.add(key, -1, ms))
        )
      )
    for (const { name, key: subject, max, window, clearOnSuccess } of rules) {
      const digest = createHash("sha256")
        .update(JSON.stringify(subject))
        .digest("base64url")
      const key = `${moduleId}:${name}:${digest}`
      const ms = windowMs(window)
      const counter = await withStore((store) => store.add(key, 1, ms))
      if (!counter) continue
      counted.push({ key, ms, clear: clearOnSuccess === true })
      if (counter.count > max) {
        await takeBack()
        throw new RateLimitError(Math.max(counter.resetAt - Date.now(), 0))
      }
    }
    return {
      async succeeded() {
        await Promise.all(
          counted.map(({ key, ms, clear }) =>
            withStore(async (store) => {
              if (clear) await store.reset(key)
              else await store.add(key, -1, ms)
            })
          )
        )
      },
    }
  }

  return {
    /** Opens the store, so a store that can't start stops the app from starting. */
    async start() {
      if (enabled) await store()
    },
    async close() {
      const opened = await opening?.catch(() => undefined)
      await opened?.close?.()
    },
    /** The app's limit for the operation, else the contract's, else the app's default. */
    operationLimit(
      moduleId: string,
      operation: string,
      declared: DeclaredRateLimit | undefined
    ) {
      if (!enabled) return undefined
      const id = `${moduleId}.${operation}`
      const limit = Object.hasOwn(operations, id) ? operations[id] : declared
      return (limit ?? fallback) || undefined
    },
    /** Counts one request to an operation. */
    async limitOperation(
      moduleId: string,
      operation: string,
      limit: OperationRateLimit,
      caller: { ip?: string; authUser: AuthUser | null }
    ) {
      const byUser = limit.by !== "ip" && caller.authUser
      if (!byUser && caller.ip === undefined) {
        if (!warnedAboutIp) {
          warnedAboutIp = true
          logger.warn(
            "Def9: the host doesn't pass the caller's IP address, so rate limits by IP are off."
          )
        }
        return
      }
      const key = byUser
        ? ["user", byUser.id]
        : ["ip", ipGroup(caller.ip ?? "")]
      await attempt(moduleId, [
        { ...limit, name: `operation:${operation}`, key },
      ])
    },
    /** The limiter a module's services receive. */
    forModule: (moduleId: string): ServiceRateLimit => ({
      attempt: (rules) => attempt(moduleId, enabled ? rules : []),
    }),
  }
}

export type RateLimiter = ReturnType<typeof createRateLimiter>
