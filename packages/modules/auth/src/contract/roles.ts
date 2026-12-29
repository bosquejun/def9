import {
  defineContract,
  defineEntity,
  error,
  mutation,
  query,
  resource,
  successOutput,
} from "@def9/core"
import { z } from "zod"

import { sharedErrors } from "./errors.ts"
import { permissions } from "./permissions.ts"
import { recordId, User } from "./schemas.ts"

export const Role = defineEntity({
  schema: {
    name: z
      .string()
      .trim()
      .min(1, "Give the role a name.")
      .max(64, "Keep the name to 64 characters or fewer."),
  },
  idPrefix: "rol",
})

const permissionNames = z
  .array(z.string().min(1))
  .max(1000)
  .describe("Full permission names, such as feedback:items.create.")
export const RolePermissions = z.object({
  id: z.string().describe("ID of the role."),
  permissions: permissionNames,
})
export const Permission = z.object({
  name: z.string(),
  description: z.string(),
  label: z.string().optional(),
  scope: z
    .enum(["app", "tenant"])
    .optional()
    .describe(
      'Where a role may grant it: "tenant" also inside a tenant, such as an organization, or "app" only when held app-wide. Missing in an app without tenants.'
    ),
  visitors: z
    .literal(true)
    .optional()
    .describe(
      "Set when the module marked it as safe for visitors, so the built-in public role may grant it."
    ),
  grantable: z
    .boolean()
    .optional()
    .describe(
      "Inside an organization, whether you may put it in a role: only when you have it there."
    ),
})

export const RoleMember = z.object({
  id: z.string().describe("ID of the user."),
  email: User.shape.email,
  name: User.shape.name,
  assignedAt: z.iso.datetime().describe("When the user got the role."),
})

export const RoleChoice = Role.pick({ id: true, name: true }).extend({
  grantable: z
    .boolean()
    .describe("Whether you may give this role to someone, or take it away."),
})
const roleIdList = z
  .union([z.array(z.string()), z.string().transform((ids) => ids.split(","))])
  .pipe(z.array(z.string().min(1)).min(1).max(100))
  .describe("Role IDs separated by commas, at most 100.")

const roleAssignment = z.object({
  userId: z.string().min(1),
  roleId: z.string().min(1),
})

export const roles = defineContract({
  permissions,
  errors: {
    ROLE_NAME_TAKEN: error({
      kind: "conflict",
      message: "A role with this name already exists.",
    }),
    ROLE_NOT_ALLOWED: sharedErrors.ROLE_NOT_ALLOWED,
    ROLE_NOT_FOUND: sharedErrors.ROLE_NOT_FOUND,
    ROLE_PROTECTED: error({
      kind: "forbidden",
      message: "This built-in role does not allow this change.",
    }),
    UNKNOWN_PERMISSION: error({
      kind: "bad_request",
      message: "No installed module declares this permission.",
      details: z.object({ permissions: z.array(z.string()) }),
    }),
    USER_NOT_FOUND: sharedErrors.USER_NOT_FOUND,
    LAST_SYSTEM_ADMIN: error({
      kind: "conflict",
      message: "The last system admin must keep the role.",
    }),
  },
  operations: {
    roles: resource(Role, {
      auth: permissions.roles.manage,
      tenant: "optional",
      operations: ["list", "get", "getMany", "remove"],
    }),
    createRole: mutation({
      path: "/roles",
      auth: permissions.roles.manage,
      tenant: "optional",
      label: "Create Role",
      description:
        "Creates a role that grants nothing yet. A role created inside an organization belongs to it, and no other can see or use it.",
      input: Role.pick({ name: true }),
      output: Role,
      errors: ["ROLE_NAME_TAKEN"],
    }),
    renameRole: mutation({
      path: "/roles/{id}",
      method: "PATCH",
      auth: permissions.roles.manage,
      tenant: "optional",
      label: "Rename Role",
      description: "Changes a role's name. The people who hold it keep it.",
      input: Role.pick({ name: true }).extend({ id: recordId }),
      output: Role,
      errors: [
        "ROLE_NOT_FOUND",
        "ROLE_NAME_TAKEN",
        "ROLE_NOT_ALLOWED",
        "ROLE_PROTECTED",
      ],
    }),
    listRoleNames: query({
      path: "/roles/names",
      auth: permissions.roles.manage,
      label: "List Role Names",
      description:
        "The ID and name of every role you can give someone app-wide, by name, to choose one from.",
      input: z.object({}),
      output: z.array(Role.pick({ id: true, name: true })),
    }),
    listRoleChoices: query({
      path: "/roles/choices",
      // Roles held in a tenant count there, so someone who manages an
      // organization's members can choose a role without managing roles.
      tenant: "optional",
      label: "List Role Choices",
      description:
        "The roles you may give to someone, by name: those that grant only permissions you have. Add ids to also get the names of roles you already know the IDs of, such as those members hold.",
      input: z.object({ ids: roleIdList.optional() }),
      output: z.array(RoleChoice),
    }),
    listPermissions: query({
      path: "/roles/permissions",
      auth: permissions.roles.manage,
      tenant: "optional",
      label: "List Permissions",
      description:
        "Every permission the installed modules declare, or inside an organization those that count there.",
      input: z.object({}),
      output: z.array(Permission),
    }),
    getRolePermissions: query({
      path: "/roles/permissions/{id}",
      auth: permissions.roles.manage,
      tenant: "optional",
      label: "Get Role Permissions",
      description: "The permissions a role grants.",
      input: z.object({ id: recordId }),
      output: RolePermissions,
      errors: ["ROLE_NOT_FOUND"],
    }),
    setRolePermissions: mutation({
      path: "/roles/permissions/{id}",
      method: "PUT",
      auth: permissions.roles.manage,
      tenant: "optional",
      label: "Set Role Permissions",
      description:
        "Replaces everything the role grants. Inside an organization, a role can only grant what you may do there.",
      input: RolePermissions.extend({ id: recordId }),
      output: RolePermissions,
      errors: [
        "ROLE_NOT_FOUND",
        "ROLE_NOT_ALLOWED",
        "ROLE_PROTECTED",
        "UNKNOWN_PERMISSION",
      ],
    }),
    listRoleMembers: query({
      path: "/roles/members/{id}",
      auth: permissions.roles.manage,
      label: "List Role Members",
      description: "The users who hold a role, most recently given first.",
      input: z.object({ id: recordId.describe("ID of the role.") }),
      paginate: true,
      output: z.array(RoleMember),
      errors: ["ROLE_NOT_FOUND"],
    }),
    listUserRoles: query({
      path: "/roles/assignments/{id}",
      auth: permissions.roles.manage,
      label: "List User Roles",
      description:
        "The roles a user holds app-wide, including the built-in one that every signed-in person has.",
      input: z.object({ id: recordId.describe("ID of the user.") }),
      output: z.array(Role),
      errors: ["USER_NOT_FOUND"],
    }),
    assignRole: mutation({
      path: "/roles/assignments",
      auth: permissions.roles.manage,
      label: "Assign Role to User",
      description: "Gives a user a role. Giving it twice is harmless.",
      input: roleAssignment,
      output: successOutput,
      errors: ["USER_NOT_FOUND", "ROLE_NOT_FOUND", "ROLE_PROTECTED"],
    }),
    removeRole: mutation({
      path: "/roles/assignments/remove",
      auth: permissions.roles.manage,
      label: "Remove Role from User",
      description: "Takes a role away from a user.",
      input: roleAssignment,
      output: successOutput,
      errors: ["LAST_SYSTEM_ADMIN", "ROLE_PROTECTED"],
    }),
  },
})
