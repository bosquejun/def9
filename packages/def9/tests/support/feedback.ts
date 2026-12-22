import { defineContract, defineModule, query } from "@def9/core"
import { createModuleRunner, defineHandlers } from "@def9/core/server"
import { z } from "zod"

export const getTop = query({
  auth: "public",
  input: z.object({ limit: z.coerce.number().int().min(1).max(10).default(2) }),
  output: z.array(z.object({ title: z.string() })),
})

export const feedback = defineModule({
  id: "feedback",
  contract: defineContract({ operations: { getTop } }),
})

export const records = [
  { title: "Dark mode", internalId: "draft-1" },
  { title: "CSV export", internalId: "draft-2" },
]
export const handlers = defineHandlers(feedback, {
  getTop: ({ input }) => records.slice(0, input.limit),
})
export const runner = createModuleRunner(feedback, handlers)
