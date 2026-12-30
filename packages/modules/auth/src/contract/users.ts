import { defineContract, event, mutation, query, resource } from "@def9/core"
import { z } from "zod"

import { sharedErrors } from "./errors.ts"
import { permissions } from "./permissions.ts"
import { displayName, User } from "./schemas.ts"

export const users = defineContract({
  api: { baseSegment: "users" },
  permissions,
  errors: { SIGN_IN_REQUIRED: sharedErrors.SIGN_IN_REQUIRED },
  events: {
    userRemoved: event({
      payload: z.object({ id: z.string() }),
      description:
        "Someone's account was removed. Other modules still have their data, so this is the time to remove that and to end their subscription.",
    }),
  },
  operations: {
    getMe: query({
      path: "/me",
      label: "Get Your Account",
      description:
        "Your own account. Anyone signed in may call it, whatever their roles.",
      input: z.object({}),
      output: User,
      errors: ["SIGN_IN_REQUIRED"],
    }),
    updateMe: mutation({
      path: "/me",
      method: "PATCH",
      label: "Update Your Account",
      description: "Changes your own name. Send null to remove it.",
      input: z.strictObject({ name: displayName.nullable() }),
      output: User,
      errors: ["SIGN_IN_REQUIRED"],
    }),
    users: resource(User, {
      path: "/",
      auth: permissions.users,
      readOnly: ["email"],
      search: ["name", "email"],
      operations: ["list", "get", "getMany", "update", "remove"],
    }),
  },
})
