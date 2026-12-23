import type { Def9Error, Operation } from "@def9/core"
import type {
  DataTag,
  MutationFunctionContext,
  QueryFunctionContext,
} from "@tanstack/query-core"
import type { z } from "zod"

import type { CallResult } from "../types.ts"

type Input<Definition extends Operation> = z.input<Definition["input"]>

/** The input, which may be left out when every field is optional. */
type Arguments<Value> = {} extends Value ? [input?: Value] : [input: Value]

/** What the cache holds: the data, or the whole page when the query has pages. */
export type QueryData<Definition extends Operation> = Definition extends {
  paginate: true
}
  ? CallResult<Definition>
  : CallResult<Definition>["data"]

/**
 * Starts with the module ID and the operation's name, so `["feedback"]` matches
 * every query of the feedback module.
 */
export type QueryKey = readonly [module: string, ...path: unknown[]]

type Retry = (failureCount: number, error: Def9Error) => boolean

export type QueryOptions<Data> = {
  queryKey: DataTag<QueryKey, Data, Def9Error>
  queryFn: (context: Pick<QueryFunctionContext, "signal">) => Promise<Data>
  retry: Retry
}

export type InfiniteQueryOptions<Page> = {
  queryKey: DataTag<
    QueryKey,
    { pages: Page[]; pageParams: (string | undefined)[] },
    Def9Error
  >
  queryFn: (context: {
    signal: AbortSignal
    pageParam: string | undefined
  }) => Promise<Page>
  initialPageParam: string | undefined
  getNextPageParam: (lastPage: Page) => string | undefined
  retry: Retry
}

export type MutationSettings = {
  /**
   * Whether success marks every query of the module as stale, so those on
   * screen load again. Defaults to true.
   */
  invalidate?: boolean
}

/** Settings for a mutation that is safe to send again. */
export type IdempotentMutationSettings<Variables = unknown> =
  MutationSettings & {
    /**
     * Names each request, so trying again with the same key gets the first
     * answer. The client makes a new key for each call of mutate() without it.
     */
    idempotencyKey?: string | ((variables: Variables) => string)
  }

export type MutationOptions<Data, Variables> = {
  mutationKey: QueryKey
  mutationFn: (
    variables: Variables,
    context: MutationFunctionContext
  ) => Promise<Data>
}

type QueryMethods<Definition extends Operation> = {
  /** The key of this query with this input, or of all its inputs when left out. */
  queryKey(
    input?: Input<Definition>
  ): DataTag<QueryKey, QueryData<Definition>, Def9Error>
  /** Options for `useQuery`, `useSuspenseQuery`, `prefetchQuery` and the like. */
  queryOptions(
    ...input: Arguments<Input<Definition>>
  ): QueryOptions<QueryData<Definition>>
}

type InfiniteQueryMethods<Definition extends Operation> = {
  /** Options for `useInfiniteQuery`, which follow each page's `nextCursor`. */
  infiniteQueryOptions(
    ...input: Arguments<Omit<Input<Definition>, "cursor">>
  ): InfiniteQueryOptions<CallResult<Definition>>
}

type MutationMethods<Definition extends Operation> = {
  mutationKey(): QueryKey
  /** Options for `useMutation`. */
  mutationOptions(
    settings?: Definition extends { idempotent: true }
      ? IdempotentMutationSettings<Input<Definition>>
      : MutationSettings
  ): MutationOptions<
    CallResult<Definition>["data"],
    {} extends Input<Definition> ? Input<Definition> | void : Input<Definition>
  >
}

type OperationOptions<Definition extends Operation> = Definition extends {
  method: string
}
  ? MutationMethods<Definition>
  : Definition extends { paginate: true }
    ? QueryMethods<Definition> & InfiniteQueryMethods<Definition>
    : QueryMethods<Definition>

/** The client's shape, with TanStack Query options in place of calls. */
export type ClientQueryOptions<Api> = {
  readonly [Name in keyof Api]: Api[Name] extends {
    readonly operation: string
    readonly definition: infer Definition extends Operation
  }
    ? OperationOptions<Definition>
    : ClientQueryOptions<Api[Name]>
}
