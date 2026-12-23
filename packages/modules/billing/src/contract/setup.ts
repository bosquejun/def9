import {
  defineContract,
  error,
  mutation,
  query,
  successOutput,
  webhook,
} from "@def9/core"
import { z } from "zod"

import { sharedErrors } from "./errors.ts"
import { permissions } from "./permissions.ts"
import { Interval, Plan } from "./schemas.ts"

const timestamp = z.iso.datetime()

/** What is wrong with a price in the config, compared with Stripe. */
export const PriceProblem = z
  .enum([
    "missing",
    "inactive",
    "wrong_interval",
    "not_fixed",
    "shared_product",
  ])
  .describe(
    "missing: Stripe has no such price. inactive: it is archived there. wrong_interval: it isn't paid once a month or once a year, as the config says. not_fixed: it has tiers, metered usage or an amount people choose. shared_product: another plan's price belongs to the same Stripe product, so a switch between them can't be told apart."
  )

const ConfiguredPrice = z.object({
  interval: Interval,
  reference: z.string().describe("The lookup key or price ID in the config."),
  priceId: z.string().nullable(),
  amount: z.int().nullable(),
  currency: z.string().nullable(),
  problem: PriceProblem.nullable(),
})

export const StripeEvent = z.object({
  id: z.string(),
  type: z.string().describe("Stripe's name for it, such as invoice.paid."),
  status: z
    .enum(["pending", "done", "failed"])
    .describe("A failed event is tried again every hour."),
  source: z
    .enum(["webhook", "catch_up"])
    .describe(
      "webhook: Stripe sent it. catch_up: it never arrived, and the hourly check found it."
    ),
  problem: z.string().nullable().describe("Why handling it failed."),
  occurredAt: timestamp,
  createdAt: timestamp.describe("When the app got it."),
})

/** How billing is connected to Stripe, and what Stripe sends. */
export const setup = defineContract({
  permissions,
  errors: {
    BILLING_NOT_SET_UP: sharedErrors.BILLING_NOT_SET_UP,
    STRIPE_UNAVAILABLE: sharedErrors.STRIPE_UNAVAILABLE,
    EVENT_NOT_FOUND: error({
      kind: "not_found",
      message: "No event has this ID.",
    }),
    INVALID_SIGNATURE: error({
      kind: "bad_request",
      message:
        "The signature doesn't match. Check that the signing secret belongs to this webhook endpoint.",
    }),
    SNAPSHOT_REQUIRED: error({
      kind: "bad_request",
      message:
        "This event is thin, so it lacks what billing reads. In Stripe, add an endpoint with Snapshot as its payload format instead.",
    }),
    WRONG_MODE: error({
      kind: "bad_request",
      message:
        "This event is from the other mode. Use the test endpoint with a test key, and the live one with a live key.",
    }),
  },
  operations: {
    getMode: query({
      path: "/mode",
      auth: permissions.customers.read,
      label: "Get Mode",
      description:
        "Whether the app takes payments, and whether they are only tests. It doesn't ask Stripe, so it's quick.",
      input: z.object({}),
      output: z.object({
        canPay: z
          .boolean()
          .describe(
            "Whether the app takes payments, which needs a Stripe key."
          ),
        testMode: z
          .boolean()
          .describe(
            "Whether payments are only tests, made with a Stripe test key."
          ),
      }),
    }),
    getSetup: query({
      path: "/setup",
      auth: permissions.customers.read,
      label: "Get Setup",
      description:
        "Whether the Stripe key works, whether events arrive, and each plan's prices with their problems.",
      input: z.object({}),
      output: z.object({
        key: z
          .enum(["missing", "working", "refused", "unreachable"])
          .describe("What Stripe says about the key at the moment."),
        testMode: z.boolean(),
        webhook: z.object({
          secret: z.boolean().describe("Whether the signing secret is set."),
          lastReceivedAt: timestamp.nullable(),
          lastMissedAt: timestamp
            .nullable()
            .describe(
              "When the hourly check last found an event that never arrived."
            ),
        }),
        appUrl: z.string().nullable(),
        plans: z.array(
          Plan.omit({ prices: true }).extend({
            prices: z.array(ConfiguredPrice),
          })
        ),
        pricesReadAt: timestamp.nullable(),
      }),
    }),
    refreshPlans: mutation({
      path: "/setup/refresh-plans",
      auth: permissions.customers.manage,
      label: "Refresh Plans",
      description:
        "Reads the plans' prices from Stripe now, instead of within the hour.",
      input: z.object({}),
      output: successOutput,
      errors: ["BILLING_NOT_SET_UP", "STRIPE_UNAVAILABLE"],
    }),
    listEvents: query({
      path: "/events",
      auth: permissions.customers.read,
      paginate: true,
      label: "List Events",
      description: "What Stripe sent in the last 30 days, the newest first.",
      input: z.object({
        status: StripeEvent.shape.status.optional(),
      }),
      output: z.array(StripeEvent),
    }),
    retryEvent: mutation({
      path: "/events/retry/{id}",
      auth: permissions.customers.manage,
      label: "Retry Event",
      description: "Handles a Stripe event again now.",
      input: z.object({ id: z.string().min(1).max(255) }),
      output: successOutput,
      errors: ["EVENT_NOT_FOUND"],
    }),
    receiveStripeEvent: webhook({
      path: "/webhooks/stripe",
      headers: ["stripe-signature"],
      label: "Receive Stripe Event",
      description:
        "Where Stripe sends its events. It refuses a request that Stripe didn't sign.",
      errors: [
        "BILLING_NOT_SET_UP",
        "INVALID_SIGNATURE",
        "SNAPSHOT_REQUIRED",
        "WRONG_MODE",
      ],
    }),
  },
})
