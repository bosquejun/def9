import admin from "@def9/admin"
import auth from "@def9/auth"
import { defineConfig } from "@def9/core"
import { fastify, fastifyEnv } from "@def9/fastify"
import feedback from "@def9/feedback"
import { sqlite } from "@def9/sqlite"

export default defineConfig({
  // A port of its own, so every sample can run at once.
  framework: fastify({
    port: fastifyEnv.values().DEF9_PORT ?? 39470,
    scalar: { title: "Def9 Single-Tenant Sample API" },
  }),
  database: sqlite(),
  // Nothing here supplies tenants, so everyone shares one feedback board.
  modules: [auth(), feedback(), admin({ title: "Single-Tenant Sample" })],
})
