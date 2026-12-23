import { z } from "zod"

import type { Module } from "../contract/module.ts"
import type { Operation } from "../contract/operations.ts"
import { flattenOperations } from "../contract/resource.ts"
import { windowSchema } from "../rate-limit/rules.ts"

/** The header a caller names a request in, so it can safely send it again. */
export const idempotencyHeader = "idempotency-key"

/** A key as a caller sends it. It can hold anything, such as a UUID. */
export const idempotencyKeySchema = z
  .string()
  .regex(/^[\x21-\x7e]{1,255}$/, "Expected 1 to 255 visible ASCII characters")

export const defaultKeepFor = "24h"

export const idempotencySchema = z
  .strictObject({
    keepFor: windowSchema
      .optional()
      .describe(
        'How long the answer to a request with an Idempotency-Key is kept, such as "24h". Afterwards the same key counts as new. Defaults to 24h.'
      ),
  })
  .describe("Requests that callers can safely send again.")

/** Whether a caller can send the operation again with the same key. */
export function isIdempotent(definition: Operation) {
  return "idempotent" in definition && definition.idempotent === true
}

export function hasIdempotentOperations({ contract }: Module) {
  return flattenOperations(contract.operations).some(([, definition]) =>
    isIdempotent(definition)
  )
}

/** How every transport reports a problem with a key, so callers see one shape. */
export const idempotencyErrors = {
  idempotency_not_supported: {
    code: "IDEMPOTENCY_NOT_SUPPORTED",
    kind: "bad_request",
    message:
      "This operation takes no Idempotency-Key, so sending it again would run it again. Send the request without the key.",
  },
  idempotency_key_invalid: {
    code: "IDEMPOTENCY_KEY_INVALID",
    kind: "bad_request",
    message: "An Idempotency-Key has 1 to 255 visible ASCII characters.",
  },
  idempotency_key_reused: {
    code: "IDEMPOTENCY_KEY_REUSED",
    kind: "unprocessable_entity",
    message:
      "This Idempotency-Key was sent before with other input. Use a new key for a new request.",
  },
  request_in_progress: {
    code: "REQUEST_IN_PROGRESS",
    kind: "conflict",
    message: "This request is still being processed. Try again in a moment.",
  },
  outcome_unknown: {
    code: "OUTCOME_UNKNOWN",
    kind: "internal",
    message: "This may have gone through. Check before you try again.",
  },
} as const

/** What an unknown outcome tells the caller besides its message. */
export const outcomeDetailsSchema = z.object({
  saved: z
    .boolean()
    .nullable()
    .describe(
      "Whether a transaction of the request was stored, or null when the database couldn't tell. Changes made outside a transaction, or in another service, leave no trace here."
    ),
})
