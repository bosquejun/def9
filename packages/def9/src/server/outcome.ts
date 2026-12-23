import { z } from "zod"

import type { Logger } from "../app/logger.ts"
import { sessionEffectSchema, type SessionEffect } from "../app/session.ts"
import {
  AppError,
  PublicAppError,
  type ErrorDefinition,
} from "../contract/errors.ts"
import { ExtensionFailedError } from "../contract/extensions.ts"
import type { Operation } from "../contract/operations.ts"
import { Page } from "../data/pagination.ts"
import { RateLimitError } from "../rate-limit/rules.ts"
import type { InvokeResult, InvokeSuccess } from "./api.ts"
import { PolicyDenied } from "./resources/index.ts"

export function rateLimited({ retryAfterMs }: RateLimitError) {
  return { kind: "rate_limited", retryAfterMs } as const
}

/** The session a handler reads, and the change it asks the transport for. */
export function createSessionChanges(
  token: string | undefined,
  /** Why the operation may not change the session, if it may not. */
  refusal: string | undefined
) {
  let effect: { session: SessionEffect } | undefined
  function change(session: SessionEffect | (() => SessionEffect)) {
    if (refusal) throw new Error(refusal)
    effect = { session: typeof session === "function" ? session() : session }
  }
  return {
    change,
    session: Object.freeze({
      token,
      set(token: string, options: { expiresAt: string }) {
        change(() => sessionEffectSchema.parse({ token, ...options }))
      },
      clear: () => change(null),
    }),
    effect: () => effect,
  }
}

/** Turns what a handler threw into a result. Throws it again when nobody declared it. */
async function readFailure(
  failure: unknown,
  errors: ReadonlyMap<string, ErrorDefinition>,
  logger: Logger
): Promise<InvokeResult> {
  if (failure instanceof PolicyDenied) return { kind: "forbidden" }
  if (failure instanceof RateLimitError) return rateLimited(failure)
  if (failure instanceof ExtensionFailedError) {
    logger.error(failure.message, {
      extension: failure.extension,
      err: failure.cause,
    })
    return { kind: "extension_failed", extension: failure.extension }
  }
  if (!(failure instanceof AppError)) throw failure
  const error = errors.get(failure.code)
  if (!error) throw failure

  const details = await (error.details ?? z.undefined()).parseAsync(
    failure.details
  )
  return {
    kind: "operation_error",
    code: failure.code,
    message:
      failure instanceof PublicAppError ? failure.message : error.message,
    errorKind: error.kind,
    ...(details === undefined ? {} : { details }),
  }
}

/** Checks what a handler returned against the operation's output. */
async function readOutput(
  name: string,
  definition: Operation,
  result: unknown
): Promise<InvokeSuccess> {
  if (!("paginate" in definition && definition.paginate)) {
    return { kind: "success", data: await definition.output.parseAsync(result) }
  }
  if (!(result instanceof Page)) {
    throw new Error(`Paginated operation ${name} must return page()`)
  }
  return {
    kind: "success",
    data: await definition.output.parseAsync(result.data),
    meta: { pagination: result.pagination },
  }
}

/** Runs a handler and turns its answer into a result. Unexpected errors pass through. */
export async function runHandler(
  operation: {
    /** The full name, such as `feedback.submit`. */
    name: string
    definition: Operation
    errors: ReadonlyMap<string, ErrorDefinition>
    logger: Logger
  },
  run: () => unknown
): Promise<InvokeResult> {
  let result: unknown
  try {
    result = await run()
  } catch (failure) {
    return readFailure(failure, operation.errors, operation.logger)
  }
  return readOutput(operation.name, operation.definition, result)
}
