import admin from "@def9/admin"
import auth, { bearer, session } from "@def9/auth"
import billing from "@def9/billing"
import { stripe } from "@def9/billing/stripe"
import { fastify } from "@def9/fastify"
import organizations from "@def9/organizations"
import feedback from "@def9/feedback"
import { sqlite } from "@def9/sqlite"
import { defineConfig, defineEnv } from "@def9/core"
import { z } from "zod"

import {
  billingCustomer,
  cancelRemovedOrganization,
  plans,
} from "./config/billing.ts"

const env = defineEnv({
  DEF9_SAMPLE_STRIPE_URL: z
    .url()
    .optional()
    .describe(
      "Where a stand-in for Stripe listens. scripts/try-billing.mjs sets it."
    ),
})

export default defineConfig({
  env,
  framework: fastify({ scalar: { title: "Def9 Sample API" } }),
  database: sqlite(),
  // Cookie sessions for browsers, plus API keys from POST /api/v1/auth/api-keys.
  modules: [
    auth({ strategies: [session(), bearer()] }),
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
