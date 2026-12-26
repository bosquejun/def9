import { defineModel } from "@def9/core/server"
import { z } from "zod"

import admin from "../../index.ts"

/** The app has one choice, so its row always has this ID. */
export const usageRowId = "app"

export const usageModel = defineModel(admin, {
  name: "usage",
  primaryKey: { column: "id" },
  schema: z.object({
    id: z.string(),
    /** Whether the app shares anonymous usage data with Def9. */
    shares: z.boolean(),
    /** The random ID the app reports under. It says nothing about anyone. */
    reporterId: z.string(),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
  }),
})
