import admin from "@def9/admin"
import auth, { bearer, github, google, session } from "@def9/auth"
import billing from "@def9/billing"
import { stripe } from "@def9/billing/stripe"
import { fastify } from "@def9/fastify"
import organizations from "@def9/organizations"
import feedback from "@def9/feedback"
import { postgres, postgresEnv, postgresJobs } from "@def9/postgres"
import { sqlite } from "@def9/sqlite"
import { defineConfig, defineEnv } from "@def9/core"
import { z } from "zod"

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
  DEF9_SAMPLE_STRIPE_URL: z
    .url()
    .optional()
    .describe(
      "Where a stand-in for Stripe listens. scripts/try-billing.mjs sets it."
    ),
  DEF9_SAMPLE_SIGN_IN_URL: z
    .url()
    .optional()
    .describe(
      "Where a stand-in for Google and GitHub listens. scripts/try-sign-in.mjs sets it."
    ),
})

const usesPostgres = env.values().DEF9_POSTGRES_URL !== undefined
const signIn = { url: env.values().DEF9_SAMPLE_SIGN_IN_URL }

export default defineConfig({
  env,
  framework: fastify({ scalar: { title: "Def9 Sample API" } }),
  database: usesPostgres ? postgres() : sqlite(),
  ...(usesPostgres && { jobs: { store: postgresJobs() } }),
  // Cookie sessions for browsers, plus API keys from POST /api/v1/auth/api-keys.
  modules: [
    auth({
      strategies: [session(), bearer()],
      // Their buttons appear once their client IDs and secrets are set.
      signInWith: [google(signIn), github(signIn)],
    }),
    // Makes the app multi-tenant: each organization gets its own feedback.
    organizations(),
    // The original sample already owns the feedback table and its ledger.
    { ...feedback(), migrations: "app" },
    billing({
      plans,
      provider: stripe({ apiUrl: env.values().DEF9_SAMPLE_STRIPE_URL }),
    }),
    admin({ title: "Def9 Admin" }),
  ],
  bindings: [billingCustomer],
  listeners: [cancelRemovedOrganization],
})
