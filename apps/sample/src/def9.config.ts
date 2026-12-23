import admin from "@def9/admin"
import auth, { bearer, session } from "@def9/auth"
import billing from "@def9/billing"
import { stripe } from "@def9/billing/stripe"
import { fastify } from "@def9/fastify"
import organizations from "@def9/organizations"
import feedback from "@def9/feedback"
import { sqlite } from "@def9/sqlite"
import { bind, defineConfig, defineEnv, on } from "@def9/core"
import { z } from "zod"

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
    // Nobody can pay until there's a Stripe key and prices with these names.
    billing({
      plans: [
        {
          id: "free",
          name: "Free",
          description: "For trying things out",
          features: ["1 feedback board", "Unlimited votes"],
        },
        {
          id: "pro",
          name: "Pro",
          description: "For one busy team",
          features: ["10 feedback boards", "Priority help"],
          trialDays: 14,
          prices: { month: "pro_monthly", year: "pro_yearly" },
        },
        {
          id: "team",
          name: "Team",
          description: "For several teams that share their work",
          features: ["Unlimited feedback boards", "Single sign-on"],
          prices: { month: "team_monthly", year: "team_yearly" },
        },
      ],
      provider: stripe({ apiUrl: env.values().DEF9_SAMPLE_STRIPE_URL }),
    }),
    admin({ title: "Def9 Admin" }),
  ],
  bindings: [
    // Receipts and invoices are for the organization, not for who pays.
    bind(
      billing.contract.extensionPoints.resolveCustomer,
      async ({ user }, { api }) => {
        const { data } = await api(organizations).getOrganization({})
        return { name: data.name, email: user.email }
      }
    ),
  ],
  listeners: [
    on(organizations.contract.events.organizationRemoved, {
      name: "cancelRemovedOrganization",
      run: async ({ id }, { api }) => {
        await api(billing).cancelCustomer({ id, when: "now" })
      },
    }),
  ],
})
