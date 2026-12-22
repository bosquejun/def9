import { defineConfig } from "@def9/core"
import { createApp } from "@def9/core/server"
import { sqliteDb } from "@def9/sqlite"
import type { z } from "zod"

import config from "./def9.config.ts"
import type { FeedbackItem } from "@def9/feedback/contract"

const demoFeedback = [
  { id: "fbi_VmtB1dIH5eECbn8hKHWil", title: "Dark mode", votes: 2 },
  { id: "fbi_Eqvs3PMaUmOM0q8aRx_IH", title: "CSV export", votes: 1 },
]

const app = createApp(
  defineConfig({
    database: config.database,
    modules: [],
    async setup({ database }) {
      const db = sqliteDb<{ feedbacks: z.infer<typeof FeedbackItem> }>(database)
      const now = new Date().toISOString()
      await db
        .insertInto("feedbacks")
        .values(
          demoFeedback.map((item) => ({
            ...item,
            createdAt: now,
            updatedAt: now,
          }))
        )
        .onConflict((conflict) => conflict.column("id").doNothing())
        .execute()

      return []
    },
  })
)

try {
  await app.start()
} finally {
  await app.close()
}
