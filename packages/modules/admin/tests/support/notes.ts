import { defineContract, defineModule, query } from "@def9/core"
import { defineHandlers } from "@def9/core/server"
import { z } from "zod"

export const contract = defineContract({
  operations: {
    ping: query({
      auth: "public",
      input: z.object({}),
      output: z.object({ ok: z.boolean() }),
    }),
  },
})

export const notes = defineModule({
  id: "notes",
  contract,
  server: async (): Promise<unknown> => ({
    default: defineHandlers(notes, { ping: () => ({ ok: true }) }),
  }),
  admin: () => import("./notes-admin.tsx"),
})
