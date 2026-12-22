import { defineContract, mutation, query } from "@def9/core"
import { z } from "zod"

import { sharedErrors } from "./errors.ts"
import { permissions } from "./permissions.ts"
import { Member, roleId } from "./schemas.ts"

export const members = defineContract({
  permissions,
  errors: {
    MEMBER_NOT_FOUND: sharedErrors.MEMBER_NOT_FOUND,
    LAST_OWNER: sharedErrors.LAST_OWNER,
    ROLE_NOT_ALLOWED: sharedErrors.ROLE_NOT_ALLOWED,
  },
  operations: {
    listMembers: query({
      path: "/current/members",
      tenant: "required",
      label: "List Members",
      description: "Everyone in the current organization, by when they joined.",
      input: z.object({}),
      output: z.array(Member),
    }),
    changeMemberRole: mutation({
      path: "/current/members/{id}",
      method: "PATCH",
      tenant: "required",
      auth: permissions.members.manage,
      label: "Change Member Role",
      description:
        "Gives a member another role. You need every permission that their current role and the new one grant.",
      input: z.object({ id: z.string().min(1), roleId }),
      output: Member,
      errors: ["MEMBER_NOT_FOUND", "LAST_OWNER", "ROLE_NOT_ALLOWED"],
    }),
    removeMember: mutation({
      path: "/current/members/{id}",
      method: "DELETE",
      tenant: "required",
      auth: permissions.members.manage,
      label: "Remove Member",
      description:
        "Takes someone out of the current organization. You need every permission their role grants.",
      input: z.object({ id: z.string().min(1) }),
      output: z.object({ id: z.string() }),
      errors: ["MEMBER_NOT_FOUND", "LAST_OWNER", "ROLE_NOT_ALLOWED"],
    }),
  },
})
