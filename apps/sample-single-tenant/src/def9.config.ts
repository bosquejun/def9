import admin from "@def9/admin"
import auth from "@def9/auth"
import { defineConfig, defineEnv } from "@def9/core"
import { fastify, fastifyEnv } from "@def9/fastify"
import feedback from "@def9/feedback"
import { postgres, postgresEnv, postgresJobs } from "@def9/postgres"
import { sqlite } from "@def9/sqlite"

const env = defineEnv({
  // Optional here, but a mistyped address still stops the app.
  DEF9_POSTGRES_URL: postgresEnv.schema.shape.DEF9_POSTGRES_URL.optional()
    .describe("Address of a Postgres database to use instead of SQLite.")
    .meta({ secret: true }),
})

const usesPostgres = env.values().DEF9_POSTGRES_URL !== undefined

export default defineConfig({
  env,
  // A port of its own, so every sample can run at once.
  framework: fastify({
    port: fastifyEnv.values().DEF9_PORT ?? 39470,
    scalar: { title: "Def9 Single-Tenant Sample API" },
  }),
  database: usesPostgres ? postgres() : sqlite(),
  ...(usesPostgres && { jobs: { store: postgresJobs() } }),
  // Nothing here supplies tenants, so everyone shares one feedback board.
  modules: [auth(), feedback(), admin({ title: "Single-Tenant Sample" })],
})
