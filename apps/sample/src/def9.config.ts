import admin from "@def9/admin"
import auth, { bearer, session } from "@def9/auth"
import { fastify } from "@def9/fastify"
import organizations from "@def9/organizations"
import { sqlite } from "@def9/sqlite"
import { defineConfig } from "def9"

import feedback from "./modules/feedback/index.ts"

export default defineConfig({
  framework: fastify({ scalar: { title: "Def9 Sample API" } }),
  database: sqlite(),
  // Cookie sessions for browsers, plus API keys from POST /api/v1/auth/api-keys.
  modules: [
    auth({ strategies: [session(), bearer()] }),
    // Makes the app multi-tenant: each organization gets its own feedback.
    organizations(),
    feedback(),
    admin({ title: "Def9 Admin" }),
  ],
})
