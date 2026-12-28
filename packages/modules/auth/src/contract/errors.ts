import { error } from "@def9/core"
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
  ROLE_NOT_ALLOWED: error({
    kind: "forbidden",
    message: "This role grants permissions you don't have.",
  }),
  ROLE_NOT_FOUND: error({
    kind: "not_found",
    message: "No role with this ID.",
  }),
  SIGN_IN_REQUIRED: error({
    kind: "forbidden",
    message: "Only a signed-in user can do this, not an API key.",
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
  SIGN_UP_DISABLED: error({
    kind: "forbidden",
    message: "Sign-up is turned off for this app.",
  }),
  SETUP_REQUIRED: error({
    kind: "forbidden",
    message: "Create the first system admin before using accounts.",
  }),
  SESSIONS_DISABLED: error({
    kind: "forbidden",
    message: "Cookie sessions are turned off for this app.",
  }),
  RECENT_SIGN_IN_REQUIRED: error({
    kind: "forbidden",
    message:
      "Sign in again first. This takes a sign-in from the last 15 minutes.",
  }),
}
