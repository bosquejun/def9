import { id } from "def9"
import { defineModel } from "def9/server"
import { z } from "zod"

import auth from "../index.ts"

const timestamp = z.iso.datetime()

export const usersModel = defineModel(auth, {
  name: "users",
  primaryKey: { column: "id", prefix: "usr" },
  schema: z.object({
    id: id("usr"),
    email: z.string(),
    name: z.string().nullable(),
    passwordHash: z.string().nullable(),
    createdAt: timestamp,
    updatedAt: timestamp,
  }),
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

export const tokensModel = defineModel(auth, {
  name: "tokens",
  primaryKey: { column: "id", prefix: "tok" },
  schema: z.object({
    id: id("tok"),
    userId: z.string(),
    name: z.string(),
    tokenHash: z.string().describe("SHA-256 hex digest of the bearer token."),
    expiresAt: timestamp,
    createdAt: timestamp,
  }),
})
