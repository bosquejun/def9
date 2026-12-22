import type { ErrorKind } from "@def9/core"

export const statusByErrorKind = {
  bad_request: 400,
  unauthenticated: 401,
  forbidden: 403,
  not_found: 404,
  conflict: 409,
  unprocessable_entity: 422,
  rate_limited: 429,
  unavailable: 503,
} satisfies Record<ErrorKind, number>
