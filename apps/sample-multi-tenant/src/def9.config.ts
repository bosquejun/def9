import admin from "@def9/admin"
import auth from "@def9/auth"
import { defineConfig } from "@def9/core"
import { fastify, fastifyEnv } from "@def9/fastify"
import feedback from "@def9/feedback"
import organizations from "@def9/organizations"
import { sqlite } from "@def9/sqlite"

export default defineConfig({
  // A port of its own, so every sample can run at once.
  framework: fastify({
    port: fastifyEnv.values().DEF9_PORT ?? 39480,
    scalar: { title: "Def9 Multi-Tenant Sample API" },
  }),
  database: sqlite(),
  modules: [
    auth(),
    // Makes the app multi-tenant: each organization gets its own feedback.
    organizations(),
    feedback(),
    admin({ title: "Multi-Tenant Sample" }),
  ],
})
