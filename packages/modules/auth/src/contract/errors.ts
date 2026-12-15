import { error } from "def9"
import { z } from "zod"

/** Errors that operations of more than one feature can return. */
export const sharedErrors = {
  EMAIL_TAKEN: error({
    kind: "conflict",
    message: "An account with this email already exists.",
  }),
  USER_NOT_FOUND: error({
    kind: "not_found",
    message: "No user with this ID.",
  }),
  WEAK_PASSWORD: error({
    kind: "bad_request",
    message: "The password is too short.",
    details: z.object({ minLength: z.int() }),
  }),
  INVALID_TOKEN: error({
    kind: "bad_request",
    message: "The token is unknown, used or expired.",
  }),
}
