import { Def9Error } from "@def9/core"

import type {
  CallResult,
  ClientOperation,
  IdempotentCallOptions,
} from "../types.ts"
import type {
  ClientQueryOptions,
  IdempotentMutationSettings,
  MutationOptions,
  QueryKey,
} from "./types.ts"

type Settings = {
  /**
   * How often to retry a query after a lost connection or a server error.
   * Defaults to 3 in a browser and 0 on a server. A refused request, such as
   * one with bad input or without a session, is never retried.
   */
  retries?: number
}

type Send = (
  input: unknown,
  options?: IdempotentCallOptions
) => Promise<CallResult<never>>

type Call = {
  (...input: Parameters<Send>): ReturnType<Send>
  snapshot(): { tenant?: string; call: Send }
  operation: string
  definition: ClientOperation["definition"]
}

function isCall(value: unknown): value is Call {
  return typeof value === "function" && "definition" in value
}

function createOperationOptions(call: Call, retries: number) {
  const { definition } = call
  const path = call.operation.split(".") as [string, ...string[]]

  function scoped() {
    const { tenant, call: execute } = call.snapshot()
    const key: QueryKey = tenant ? [...path, { tenant }] : path
    return { key, execute }
  }

  if ("method" in definition) {
    return {
      mutationKey: () => scoped().key,
      mutationOptions: ({
        invalidate = true,
        idempotencyKey,
      }: IdempotentMutationSettings = {}): MutationOptions<
        unknown,
        unknown
      > => {
        const { key: mutationKey, execute } = scoped()
        return {
          mutationKey,
          // Invalidates here rather than in onSuccess, which the caller may replace.
          async mutationFn(variables, { client }) {
            const { data } = await execute(variables, {
              idempotencyKey:
                typeof idempotencyKey === "function"
                  ? idempotencyKey(variables)
                  : idempotencyKey,
            })
            if (invalidate) {
              void client.invalidateQueries({ queryKey: [path[0]] })
            }
            return data
          },
        }
      },
    }
  }

  const paginated = "paginate" in definition && definition.paginate === true
  const retry = (failureCount: number, error: unknown) =>
    failureCount < retries &&
    error instanceof Def9Error &&
    (error.kind === "unavailable" || error.kind === "internal")
  const queryKey = (input?: unknown, key = scoped().key): QueryKey =>
    input === undefined ? key : [...key, { type: "query", input }]

  return {
    queryKey,
    queryOptions: (input: unknown = {}) => {
      const { key, execute } = scoped()
      return {
        queryKey: queryKey(input, key),
        async queryFn({ signal }: { signal: AbortSignal }) {
          const result = await execute(input, { signal })
          return paginated ? result : result.data
        },
        retry,
      }
    },
    ...(paginated
      ? {
          infiniteQueryOptions: (input: object = {}) => {
            const { key, execute } = scoped()
            return {
              queryKey: [...key, { type: "infinite", input }],
              queryFn: ({
                signal,
                pageParam,
              }: {
                signal: AbortSignal
                pageParam: string | undefined
              }) => execute({ ...input, cursor: pageParam }, { signal }),
              initialPageParam: undefined,
              getNextPageParam: ({
                meta,
              }: {
                meta: { pagination: { nextCursor: string | null } }
              }) => meta.pagination.nextCursor ?? undefined,
              retry,
            }
          },
        }
      : {}),
  }
}

/**
 * Turns a client into TanStack Query options. They are plain objects, so every
 * TanStack Query package accepts them: React, Vue, Svelte, Solid and Angular.
 * @param api The client from `createClient()`.
 */
export function createQueryOptions<Api extends object>(
  api: Api,
  { retries = "window" in globalThis ? 3 : 0 }: Settings = {}
): ClientQueryOptions<Api> {
  const convert = (entries: object): object =>
    Object.freeze(
      Object.fromEntries(
        Object.entries(entries).map(([name, entry]) => [
          name,
          isCall(entry)
            ? Object.freeze(createOperationOptions(entry, retries))
            : convert(entry),
        ])
      )
    )
  // Each operation's contract establishes the specific option types.
  return convert(api) as ClientQueryOptions<Api>
}
