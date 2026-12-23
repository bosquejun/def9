// The plain client. It runs wherever fetch does and uses no UI framework.
// TanStack Query support is in @def9/client/query.
export { createClient, type ClientOptions } from "./client.ts"
export { formErrors, type FormErrors } from "./form-errors.ts"
export type {
  CallOptions,
  CallResult,
  Client,
  ClientOperation,
  IdempotentCallOptions,
  Json,
} from "./types.ts"
export { Def9Error, isError } from "@def9/core"
