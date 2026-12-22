import admin from "@def9/admin"
import auth, { bearer, session } from "@def9/auth"
import { fastify } from "@def9/fastify"
import organizations from "@def9/organizations"
import feedback from "@def9/feedback"
import { sqlite } from "@def9/sqlite"
import { defineConfig } from "@def9/core"

export default defineConfig({
  framework: fastify({ scalar: { title: "Def9 Sample API" } }),
  database: sqlite(),
  // Cookie sessions for browsers, plus API keys from POST /api/v1/auth/api-keys.
  modules: [
    auth({ strategies: [session(), bearer()] }),
    // Makes the app multi-tenant: each organization gets its own feedback.
    organizations(),
    // The original sample already owns the feedback table and its ledger.
    { ...feedback(), migrations: "app" },
    admin({ title: "Def9 Admin" }),
  ],
})
