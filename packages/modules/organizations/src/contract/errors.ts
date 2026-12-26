import { error } from "@def9/core"

/** Errors that operations of more than one feature can return. */
export const sharedErrors = {
  MEMBER_NOT_FOUND: error({
    kind: "not_found",
    message: "No member of this organization has this ID.",
  }),
  LAST_OWNER: error({
    kind: "conflict",
    message:
      "An organization needs at least one member with the owner role. Give it to someone else first.",
  }),
  ROLE_NOT_ALLOWED: error({
    kind: "forbidden",
    message: "This role grants permissions you don't have.",
  }),
  NOT_ADOPTED: error({
    kind: "conflict",
    message:
      "This is data from before the app had organizations. Someone has to adopt it first.",
  }),
  SIGN_IN_REQUIRED: error({
    kind: "forbidden",
    message: "Only a signed-in person can do this, not an API key.",
  }),
}
