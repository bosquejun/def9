import { Def9Error } from "def9"

import type { CallOptions, CallResult, ClientOperation } from "../types.ts"
import type {
  ClientQueryOptions,
  MutationOptions,
  MutationSettings,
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

type Call = {
  (input: unknown, options?: CallOptions): Promise<CallResult<never>>
  operation: string
  definition: ClientOperation["definition"]
}

function isCall(value: unknown): value is Call {
  return typeof value === "function" && "definition" in value
}

function createOperationOptions(call: Call, retries: number) {
  const { definition } = call
  const path = call.operation.split(".") as [string, ...string[]]

  if ("method" in definition) {
    const mutationKey: QueryKey = path
    return {
      mutationKey: () => mutationKey,
      mutationOptions: ({
        invalidate = true,
      }: MutationSettings = {}): MutationOptions<unknown, unknown> => ({
        mutationKey,
        // Invalidates here rather than in onSuccess, which the caller may replace.
        async mutationFn(variables, { client }) {
          const { data } = await call(variables)
          if (invalidate) {
            void client.invalidateQueries({ queryKey: [path[0]] })
          }
          return data
        },
      }),
    }
  }

  const paginated = "paginate" in definition && definition.paginate === true
  const retry = (failureCount: number, error: unknown) =>
    failureCount < retries &&
    error instanceof Def9Error &&
    (error.kind === "unavailable" || error.kind === "internal")
  const queryKey = (input?: unknown): QueryKey =>
    input === undefined ? path : [...path, { type: "query", input }]

  return {
    queryKey,
    queryOptions: (input: unknown = {}) => ({
      queryKey: queryKey(input),
      async queryFn({ signal }: { signal: AbortSignal }) {
        const result = await call(input, { signal })
        return paginated ? result : result.data
      },
      retry,
    }),
    ...(paginated
      ? {
          infiniteQueryOptions: (input: object = {}) => ({
            queryKey: [...path, { type: "infinite", input }],
            queryFn: ({
              signal,
              pageParam,
            }: {
              signal: AbortSignal
              pageParam: string | undefined
            }) => call({ ...input, cursor: pageParam }, { signal }),
            initialPageParam: undefined,
            getNextPageParam: ({
              meta,
            }: {
              meta: { pagination: { nextCursor: string | null } }
            }) => meta.pagination.nextCursor ?? undefined,
            retry,
          }),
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
