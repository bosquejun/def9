import admin from "@def9/admin"
import auth, { github, google } from "@def9/auth"
import billing from "@def9/billing"
import { defineConfig, defineEnv } from "@def9/core"
import { fastify, fastifyEnv } from "@def9/fastify"
import feedback from "@def9/feedback"
import organizations from "@def9/organizations"
import { postgres, postgresEnv, postgresJobs } from "@def9/postgres"
import { sqlite, sqliteJobs } from "@def9/sqlite"

import {
  billingCustomer,
  cancelRemovedOrganization,
  plans,
} from "./config/billing.ts"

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
    port: fastifyEnv.values().DEF9_PORT ?? 39480,
    scalar: { title: "Def9 Multi-Tenant Sample API" },
  }),
  database: usesPostgres ? postgres() : sqlite(),
  // Payments and events wait in the database, so a restart loses none.
  jobs: { store: usesPostgres ? postgresJobs() : sqliteJobs() },
  modules: [
    // Their buttons appear once their client IDs and secrets are set.
    auth({ signInWith: [google(), github()] }),
    // Makes the app multi-tenant: each organization gets its own feedback.
    organizations(),
    feedback(),
    billing({ plans }),
    admin({ title: "Multi-Tenant Sample" }),
  ],
  bindings: [billingCustomer],
  listeners: [cancelRemovedOrganization],
})
