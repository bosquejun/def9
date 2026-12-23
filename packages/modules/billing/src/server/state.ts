import { defineService, UniqueConflictError } from "@def9/core/server"
import type { z } from "zod"

import billing from "../index.ts"
import { stateModel } from "./models.ts"

/** Single facts about the provider, by name, for the mode in use. */
export const stateService = defineService(billing, {
  lifetime: "module",
  setup: ({ model, options: { provider } }) => {
    const state = model(stateModel)
    const idOf = (name: string) =>
      `${provider.id}.${provider.live ? "live" : "test"}.${name}`
    return {
      /** What is stored under a name. Null for nothing, or for an older shape. */
      async read<Schema extends z.ZodType>(name: string, schema: Schema) {
        const row = await state.findById(idOf(name), { select: ["value"] })
        return row ? (schema.safeParse(row.value).data ?? null) : null
      },
      async write(name: string, value: Record<string, unknown>) {
        const id = idOf(name)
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
