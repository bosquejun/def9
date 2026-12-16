import { id } from "def9"
import { defineModel } from "def9/server"
import { z } from "zod"

import { Role, User } from "../contract.ts"
import auth from "../index.ts"

const timestamp = z.iso.datetime()

export const usersModel = defineModel(auth, {
  name: "users",
  primaryKey: { column: "id", prefix: "usr" },
  schema: User.extend({ passwordHash: z.string().nullable() }),
})

export const sessionsModel = defineModel(auth, {
  name: "sessions",
  primaryKey: { column: "id" },
  schema: z.object({
    id: z.string().describe("SHA-256 hex digest of the cookie token."),
    userId: z.string(),
    expiresAt: timestamp,
    createdAt: timestamp,
  }),
})

export const apiKeysModel = defineModel(auth, {
  name: "api-keys",
  primaryKey: { column: "id", prefix: "key" },
  schema: z.object({
    id: id("key"),
    name: z.string(),
    createdBy: z
      .string()
      .describe("ID of the user who created the key. It outlives the user."),
    keyHash: z.string().describe("SHA-256 hex digest of the key."),
    expiresAt: timestamp,
    createdAt: timestamp,
  }),
})

export const rolesModel = defineModel(auth, {
  name: "roles",
  primaryKey: { column: "id", prefix: "rol" },
  schema: Role,
})

export const permissionsModel = defineModel(auth, {
  name: "permissions",
  primaryKey: { column: "name" },
  schema: z.object({
    name: z.string().describe("Full name of a permission Def9 has seen."),
    firstSeenAt: timestamp,
  }),
})

export const rolePermissionsModel = defineModel(auth, {
  name: "role-permissions",
  primaryKey: { column: "id" },
  schema: z.object({
    id: z.string().describe("The role ID and permission, joined by a colon."),
    roleId: z.string(),
    permission: z.string(),
  }),
})

export const userRolesModel = defineModel(auth, {
  name: "user-roles",
  primaryKey: { column: "id" },
  schema: z.object({
    id: z.string().describe("The user ID and role ID, joined by a colon."),
    userId: z.string(),
    roleId: z.string(),
    createdAt: timestamp,
  }),
})

export const apiKeyRolesModel = defineModel(auth, {
  name: "api-key-roles",
  primaryKey: { column: "id" },
  schema: z.object({
    id: z.string().describe("The key ID and role ID, joined by a colon."),
    keyId: z.string(),
    roleId: z.string(),
    createdAt: timestamp,
  }),
})

/** A user's pending password reset. Issuing another replaces it. */
export const passwordResetsModel = defineModel(auth, {
  name: "password-resets",
  primaryKey: { column: "id" },
  schema: z.object({
    id: z.string().describe("ID of the user whose password is reset."),
    tokenHash: z.string().describe("SHA-256 hex digest of the reset token."),
    issuedBy: z.string().describe("ID of the user who issued the reset."),
    expiresAt: timestamp,
  }),
})

/** Holds one row while the app waits for its first system admin. */
export const setupModel = defineModel(auth, {
  name: "setup",
  primaryKey: { column: "id" },
  schema: z.object({
    id: z.literal("setup"),
    tokenHash: z.string().describe("SHA-256 hex digest of the setup token."),
    expiresAt: timestamp.nullable(),
  }),
})
