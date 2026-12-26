import { defineModel, fk } from "@def9/core/server"
import { z } from "zod"

import organizations from "../index.ts"

const timestamp = z.iso.datetime()

export const organizationsModel = defineModel(organizations, {
  name: "organizations",
  primaryKey: { column: "id", prefix: "org" },
  schema: z.object({
    // The reserved default tenant also has a valid organization ID.
    id: z.string().min(1),
    slug: z.string(),
    name: z.string(),
    // A data: URL, so a logo needs no file storage.
    logo: z.string().nullable(),
    createdAt: timestamp,
    updatedAt: timestamp,
  }),
  unique: ["slug"],
  search: ["name", "slug"],
})

export const membersModel = defineModel(organizations, {
  name: "members",
  primaryKey: { column: "id", prefix: "mem" },
  schema: z.object({
    id: z.string(),
    organizationId: z.string(),
    userId: z.string(),
    roleId: z.string(),
    // Copied from the member's own session, so listing needs no auth call.
    email: z.string().nullable(),
    name: z.string().nullable(),
    createdAt: timestamp,
    updatedAt: timestamp,
  }),
  foreignKeys: {
    organizationId: fk(organizationsModel, { onDelete: "cascade" }),
  },
  unique: [["organizationId", "userId"]],
  indexes: ["userId"],
})

export const invitesModel = defineModel(organizations, {
  name: "invites",
  primaryKey: { column: "id", prefix: "inv" },
  schema: z.object({
    id: z.string(),
    organizationId: z.string(),
    tokenHash: z.string(),
    roleId: z.string(),
    // Made together with the organization, for whoever becomes its first owner.
    firstOwner: z.boolean(),
    createdBy: z.string(),
    expiresAt: timestamp,
    createdAt: timestamp,
    updatedAt: timestamp,
  }),
  foreignKeys: {
    organizationId: fk(organizationsModel, { onDelete: "cascade" }),
  },
  unique: ["tokenHash"],
})
