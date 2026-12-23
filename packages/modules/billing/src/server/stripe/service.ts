import { defineService } from "@def9/core/server"
import Stripe from "stripe"
import { z } from "zod"

import billing from "../../index.ts"

const { errors } = Stripe

/** Where requests go when a stand-in for Stripe's API is set. */
function addressOf(apiUrl: string | undefined) {
  if (!apiUrl) return {}
  const { protocol, hostname, port } = new URL(apiUrl)
  const secure = protocol === "https:"
  return {
    protocol: secure ? ("https" as const) : ("http" as const),
    host: hostname,
    port: port || (secure ? 443 : 80),
  }
}

/** Whether Stripe has no object with the ID that was asked for. */
const isMissing = (error: unknown) =>
  error instanceof errors.StripeInvalidRequestError &&
  error.code === "resource_missing"

/** What an operator needs to know about a refusal, without anyone's data. */
function factsOf(error: InstanceType<typeof errors.StripeError>) {
  const { type, code, param, statusCode, requestId, message } = error
  // Stripe names what a restricted key lacks, but only inside its message.
  const permission =
    error instanceof errors.StripePermissionError
      ? /\brak_\w+/.exec(message)?.[0]
      : undefined
  return {
    type,
    code,
    param,
    statusCode,
    requestId,
    ...(permission && { permission }),
  }
}

const thinSchema = z.object({ object: z.literal("v2.core.event") })

/** Whether an event is in Stripe's short format, which only says what changed. */
function isThin(body: string) {
  try {
    return thinSchema.safeParse(JSON.parse(body)).success
  } catch {
    return false
  }
}

/** The one place that talks to Stripe. */
export const stripeService = defineService(billing, {
  lifetime: "module",
  setup: ({ options, appError, logger }) => {
    const { secretKey, webhookSecret, apiUrl } = options.stripe
    const client = secretKey
      ? new Stripe(secretKey, {
          maxNetworkRetries: 2,
          timeout: 20_000,
          telemetry: false,
          appInfo: { name: "@def9/billing", url: "https://def9.dev" },
          ...addressOf(apiUrl),
        })
      : undefined

    function required() {
      if (client) return client
      logger.warn(
        "Billing has no Stripe key, so nobody can pay. Set DEF9_BILLING_STRIPE_SECRET_KEY."
      )
      throw appError("BILLING_NOT_SET_UP", "This app can't take payments yet.")
    }

    /** Hides Stripe's own message, which can name keys, people and prices. */
    function refusal(error: unknown) {
      if (!(error instanceof errors.StripeError)) return error
      logger.error("Stripe refused a request", factsOf(error))
      return appError(
        "STRIPE_UNAVAILABLE",
        "The payment service didn't answer as expected. Try again soon."
      )
    }

    return {
      ready: client !== undefined,
      /**
       * Which customers count. Without a key it's the live ones, so nobody who
       * pays loses their plan while the key is missing.
       */
      live: !secretKey || secretKey.includes("_live_"),

      /** Sends a request to Stripe. */
      async call<Result>(
        request: (stripe: Stripe) => Promise<Result>
      ): Promise<Result> {
        const stripe = required()
        try {
          return await request(stripe)
        } catch (error) {
          throw refusal(error)
        }
      },

      /** Asks Stripe for one object. Null when it has none with that ID. */
      async find<Result>(
        request: (stripe: Stripe) => Promise<Result>
      ): Promise<Result | null> {
        const stripe = required()
        try {
          return await request(stripe)
        } catch (error) {
          if (isMissing(error)) return null
          throw refusal(error)
        }
      },

      /** Whether Stripe accepts the key at the moment. */
      async checkKey() {
        if (!client) return "missing" as const
        try {
          await client.prices.list({ limit: 1 })
          return "working" as const
        } catch (error) {
          const refused =
            error instanceof errors.StripeAuthenticationError ||
            error instanceof errors.StripePermissionError
          return refused ? ("refused" as const) : ("unreachable" as const)
        }
      },

      /** The event in a signed request, or null when Stripe didn't sign it. */
      async readEvent(body: string, signature: string | undefined) {
        const stripe = required()
        if (!webhookSecret) {
          logger.warn(
            "Stripe sent an event, but its signing secret isn't set. Set DEF9_BILLING_STRIPE_WEBHOOK_SECRET."
          )
          throw appError(
            "BILLING_NOT_SET_UP",
            "This app can't take payments yet."
          )
        }
        try {
          return await stripe.webhooks.constructEventAsync(
            body,
            signature ?? "",
            webhookSecret
          )
        } catch (error) {
          if (error instanceof errors.StripeSignatureVerificationError) {
            return null
          }
          // The library checks the signature first, so Stripe did send this.
          if (!isThin(body)) throw error
          logger.warn(
            "Stripe sent a thin event, which billing can't read. Add an endpoint in Stripe with Snapshot as its payload format."
          )
          throw appError(
            "SNAPSHOT_REQUIRED",
            "This event is thin, so it lacks what billing reads. In Stripe, add an endpoint with Snapshot as its payload format instead."
          )
        }
      },
    }
  },
})
