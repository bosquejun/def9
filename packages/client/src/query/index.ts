// TanStack Query options for the client. Only types come from TanStack, so the
// app's own version and framework package are the ones that run.
export { createQueryOptions } from "./options.ts"
export type {
  ClientQueryOptions,
  IdempotentMutationSettings,
  InfiniteQueryOptions,
  MutationOptions,
  MutationSettings,
  QueryData,
  QueryKey,
  QueryOptions,
} from "./types.ts"
