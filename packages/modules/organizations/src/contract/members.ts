import { defineContract, mutation, query } from "def9"
import { z } from "zod"

import { sharedErrors } from "./errors.ts"
import { permissions } from "./permissions.ts"
import { Member, roleId } from "./schemas.ts"

export const members = defineContract({
  permissions,
  errors: {
    MEMBER_NOT_FOUND: sharedErrors.MEMBER_NOT_FOUND,
    LAST_OWNER: sharedErrors.LAST_OWNER,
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
      input: z.object({ id: z.string().min(1), roleId }),
      output: Member,
      errors: ["MEMBER_NOT_FOUND", "LAST_OWNER"],
    }),
    removeMember: mutation({
      path: "/current/members/{id}",
      method: "DELETE",
      tenant: "required",
      auth: permissions.members.manage,
      label: "Remove Member",
      description: "Takes someone out of the current organization.",
      input: z.object({ id: z.string().min(1) }),
      output: z.object({ id: z.string() }),
      errors: ["MEMBER_NOT_FOUND", "LAST_OWNER"],
    }),
  },
})
