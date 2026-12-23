import { defineService, UniqueConflictError } from "@def9/core/server"
import type { z } from "zod"

import billing from "../index.ts"
import { stateModel } from "./models.ts"

/** Single facts the module keeps between requests, by name. */
export const stateService = defineService(billing, {
  lifetime: "module",
  setup: ({ model }) => {
    const state = model(stateModel)
    return {
      /** What is stored under a name. Null for nothing, or for an older shape. */
      async read<Schema extends z.ZodType>(id: string, schema: Schema) {
        const row = await state.findById(id, { select: ["value"] })
        return row ? (schema.safeParse(row.value).data ?? null) : null
      },
      async write(id: string, value: Record<string, unknown>) {
        if (await state.update(id, { value })) return
        try {
          await state.create({ id, value })
        } catch (error) {
          if (!(error instanceof UniqueConflictError)) throw error
          await state.update(id, { value })
        }
      },
    }
  },
})
