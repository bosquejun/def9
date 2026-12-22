import auth from "@def9/auth"
import { defineConfig } from "@def9/core"
import type { DatabaseProvider } from "@def9/core/adapters"
import { createApp } from "@def9/core/server"
import feedback from "@def9/feedback"

const titles = ["Dark mode", "CSV export"]

/**
 * Adds demo feedback unless there is some already. Leaves out organizations,
 * so the rows go to the default one, and the framework, so no server starts.
 */
export async function addDemoFeedback(database: DatabaseProvider) {
  const app = createApp(
    defineConfig({
      database,
      modules: [auth(), { ...feedback(), migrations: "app" }],
    })
  )
  try {
    await app.start()
    const { createFeedback, listTopFeedbacks } = app
      .api(feedback)
      .asSystem("seed")
    const { data: existing } = await listTopFeedbacks({})
    if (existing.length) return
    for (const title of titles) await createFeedback({ title })
  } finally {
    await app.close()
  }
}
