import { Def9Error } from "@def9/core"

/**
 * Next.js bundles a monorepo's linked packages once for pages and once for
 * Route Handlers. The app that answers may come from the other copy, whose
 * errors a page's `instanceof Def9Error` doesn't recognize. This makes them the
 * caller's own.
 */
export function ownError(error: unknown) {
  if (
    !(error instanceof Error) ||
    error.name !== "Def9Error" ||
    error instanceof Def9Error
  ) {
    return error
  }
  const { message, cause, stack } = error
  const own = new Def9Error({ ...(error as Def9Error), message, cause })
  own.stack = stack
  return own
}
