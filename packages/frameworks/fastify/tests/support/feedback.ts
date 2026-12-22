import type { TestContext } from "node:test"

import { defineContract, defineModule, query } from "@def9/core"
import { createModuleRunner, defineHandlers } from "@def9/core/server"
import { mountFastify } from "@def9/fastify"
import { createRestAdapter } from "@def9/http"
import Fastify from "fastify"
import { z } from "zod"

export const feedback = defineModule({
  id: "feedback",
  contract: defineContract({
    operations: {
      getTop: query({
        path: "/",
        auth: "public",
        input: z.object({
          limit: z.coerce.number().int().min(1).max(2).default(2),
        }),
        output: z.array(z.object({ title: z.string() })),
      }),
    },
  }),
})

export const records = [
  { title: "Dark mode", internalId: "draft-1" },
  { title: "CSV export", internalId: "draft-2" },
]

export function createHost(
  t: TestContext,
  getTop: NonNullable<
    ReturnType<typeof defineHandlers<typeof feedback>>["handlers"]["getTop"]
  > = ({ input }) => records.slice(0, input.limit)
) {
  const app = Fastify()
  t.after(() => app.close())
  const runner = createModuleRunner(
    feedback,
    defineHandlers(feedback, { getTop })
  )
  mountFastify(app, createRestAdapter(runner))
  return app
}
