import { defineContract, error, mutation, query } from "@def9/core"
import { z } from "zod"

import { sharedErrors } from "./errors.ts"
import { permissions } from "./permissions.ts"
import { Invite, Organization, roleId } from "./schemas.ts"

/** A new invite, with the token to share. It is shown only once. */
export const CreatedInvite = Invite.extend({
  token: z
    .string()
    .describe(
      "Share it with the person you invite, such as in a link. It is shown only once."
    ),
})

export const invites = defineContract({
  permissions,
  errors: {
    ROLE_NOT_ALLOWED: sharedErrors.ROLE_NOT_ALLOWED,
    SIGN_IN_REQUIRED: sharedErrors.SIGN_IN_REQUIRED,
    INVITE_NOT_FOUND: error({
      kind: "not_found",
      message: "No invite of this organization has this ID.",
    }),
    INVALID_INVITE: error({
      kind: "bad_request",
      message: "The invite is unknown, used or expired. Ask for a new one.",
    }),
  },
  operations: {
    listInvites: query({
      path: "/current/invites",
      tenant: "required",
      auth: permissions.members.manage,
      label: "List Invites",
      description: "Invites of the current organization nobody has used yet.",
      input: z.object({}),
      output: z.array(Invite),
    }),
    createInvite: mutation({
      path: "/current/invites",
      tenant: "required",
      auth: permissions.members.manage,
      label: "Create Invite",
      description:
        "Creates a single-use invite to the current organization. Share its token with the person, such as in a link. It expires after a week, or what the app sets. You need every permission the role grants.",
      input: z.object({ roleId }),
      output: CreatedInvite,
      errors: ["ROLE_NOT_ALLOWED"],
    }),
    revokeInvite: mutation({
      path: "/current/invites/{id}",
      method: "DELETE",
      tenant: "required",
      auth: permissions.members.manage,
      label: "Revoke Invite",
      description: "Deletes an invite nobody has used, so it stops working.",
      input: z.object({ id: z.string().min(1) }),
      output: z.object({ id: z.string() }),
      errors: ["INVITE_NOT_FOUND"],
    }),
    acceptInvite: mutation({
      path: "/invites/accept",
      label: "Accept Invite",
      description:
        "Joins the organization an invite is for, with the role it names, and uses the invite up. You keep your current role if you're already a member. The invite stops working if whoever made it could no longer make it.",
      rateLimit: { max: 20, window: "15m" },
      input: z.object({ token: z.string().min(1).max(200) }),
      output: Organization,
      errors: ["INVALID_INVITE", "SIGN_IN_REQUIRED"],
    }),
  },
})
