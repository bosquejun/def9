import auth, { bearer, session } from "@def9/auth"
import { fastify } from "@def9/fastify"
import { sqlite } from "@def9/sqlite"
import { defineConfig } from "def9"

import feedback from "./modules/feedback/index.ts"

export default defineConfig({
  framework: fastify({ scalar: { title: "Def9 Sample API" } }),
  database: sqlite(),
  // Cookie sessions for browsers, plus API tokens from POST /api/v1/auth/tokens.
  modules: [auth({ strategies: [session(), bearer()] }), feedback()],
})
