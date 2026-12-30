import admin from "@def9/admin"
import auth, { github, google } from "@def9/auth"
import billing from "@def9/billing"
import { stripe } from "@def9/billing/stripe"
import { defineConfig, defineEnv } from "@def9/core"
import { fastify, fastifyEnv } from "@def9/fastify"
import feedback from "@def9/feedback"
import { postgres, postgresEnv, postgresJobs } from "@def9/postgres"
import { sqlite, sqliteJobs } from "@def9/sqlite"

import { cancelRemovedUser } from "./config/billing.ts"
import { plans } from "./config/plans.ts"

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
  // Payments and events wait in the database, so a restart loses none.
  jobs: { store: usesPostgres ? postgresJobs() : sqliteJobs() },
  // Nothing here supplies tenants, so everyone shares one feedback board.
  modules: [
    // Their buttons appear once their client IDs and secrets are set.
    auth({ signInWith: [google(), github()] }),
    feedback(),
    // Without organizations, each person has a subscription of their own.
    billing({ plans, provider: stripe({ managedPayments: false }) }),
    admin({ title: "Single-Tenant Sample" }),
  ],
  listeners: [cancelRemovedUser],
})
