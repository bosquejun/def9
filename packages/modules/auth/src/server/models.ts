import { id } from "@def9/core"
import { defineModel, fk } from "@def9/core/server"
import { z } from "zod"

import { Role, User } from "../contract.ts"
import auth from "../index.ts"

const timestamp = z.iso.datetime()

export const usersModel = defineModel(auth, {
  name: "users",
  primaryKey: { column: "id", prefix: "usr" },
  schema: User.extend({ passwordHash: z.string().nullable() }),
  unique: ["email"],
  search: ["name", "email"],
})

export const sessionsModel = defineModel(auth, {
  name: "sessions",
  primaryKey: { column: "id", prefix: "ses" },
  schema: z.object({
    id: id("ses"),
    tokenHash: z.string().describe("SHA-256 hex digest of the cookie token."),
    userId: z.string(),
    ip: z.string().nullable().describe("Where the session was started."),
    userAgent: z
      .string()
      .nullable()
      .describe("The browser the session was started in."),
    lastSeenAt: timestamp.describe(
      "When the session was last used, to within a few minutes."
    ),
    expiresAt: timestamp,
    createdAt: timestamp,
  }),
  unique: ["tokenHash"],
  foreignKeys: { userId: fk(usersModel, { onDelete: "cascade" }) },
})

/** An account elsewhere that a user signs in with, by the provider's own ID for it. */
export const identitiesModel = defineModel(auth, {
  name: "identities",
  primaryKey: { column: "id", prefix: "idn" },
  schema: z.object({
    id: id("idn"),
    userId: z.string(),
    provider: z
      .string()
      .describe("ID of the sign-in provider, such as google."),
    providerUserId: z
      .string()
      .describe("The provider's ID for the account, which never changes."),
    email: z
      .string()
      .nullable()
      .describe("The account's address there, so its owner can tell it apart."),
    createdAt: timestamp,
  }),
  unique: [["provider", "providerUserId"]],
  foreignKeys: { userId: fk(usersModel, { onDelete: "cascade" }) },
})

/** Invites that let someone in while sign-up was off, so each does it once. */
export const invitedAccountsModel = defineModel(auth, {
  name: "invited-accounts",
  primaryKey: { column: "id", prefix: "ina" },
  schema: z.object({
    id: id("ina"),
    inviteHash: z.string().describe("SHA-256 hex digest of the invite."),
    createdAt: timestamp,
  }),
  unique: ["inviteHash"],
})

export const apiKeysModel = defineModel(auth, {
  name: "api-keys",
  primaryKey: { column: "id", prefix: "key" },
  schema: z.object({
    id: id("key"),
    name: z.string(),
    tenantId: z
      .string()
      .describe(
        "The organization the key belongs to. Empty for the app's own."
      ),
    createdBy: z
      .string()
      .describe("ID of the user who created the key. It outlives the user."),
    keyHash: z.string().describe("SHA-256 hex digest of the key."),
    expiresAt: timestamp,
    createdAt: timestamp,
  }),
  unique: ["keyHash"],
  indexes: ["tenantId"],
})

export const rolesModel = defineModel(auth, {
  name: "roles",
  primaryKey: { column: "id", prefix: "rol" },
  schema: Role.extend({
    tenantId: z
      .string()
      .describe(
        "The organization the role belongs to. Empty for the app's own."
      ),
  }),
  unique: [["tenantId", "name"]],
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
  foreignKeys: { roleId: fk(rolesModel, { onDelete: "cascade" }) },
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
  foreignKeys: {
    userId: fk(usersModel, { onDelete: "cascade" }),
    roleId: fk(rolesModel, { onDelete: "cascade" }),
  },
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
  foreignKeys: {
    keyId: fk(apiKeysModel, { onDelete: "cascade" }),
    roleId: fk(rolesModel, { onDelete: "cascade" }),
  },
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
  foreignKeys: { id: fk(usersModel, { onDelete: "cascade" }) },
  unique: ["tokenHash"],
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
