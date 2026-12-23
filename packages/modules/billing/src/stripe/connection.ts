import Stripe from "stripe"

import { ProviderError } from "../provider.ts"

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

/** Hides Stripe's own message, which can name keys, people and prices. */
function refusal(error: unknown) {
  if (!(error instanceof errors.StripeError)) return error
  return new ProviderError("unavailable", "Stripe refused a request", {
    facts: factsOf(error),
  })
}

/** Sends requests to Stripe, and tells its refusals from other errors. */
export function openConnection(secretKey: string, apiUrl: string | undefined) {
  const stripe = new Stripe(secretKey, {
    maxNetworkRetries: 2,
    timeout: 20_000,
    telemetry: false,
    appInfo: { name: "@def9/billing", url: "https://def9.dev" },
    ...addressOf(apiUrl),
  })
  return {
    /** The event in a request, once Stripe's signature on it is checked. */
    verify: (
      body: string,
      signature: string,
      secret: string
    ): Promise<Stripe.Event> =>
      stripe.webhooks.constructEventAsync(body, signature, secret),

    /** Sends a request to Stripe. */
    async call<Result>(
      request: (stripe: Stripe) => Promise<Result>
    ): Promise<Result> {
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
      try {
        return await request(stripe)
      } catch (error) {
        if (isMissing(error)) return null
        throw refusal(error)
      }
    },

    async checkKey() {
      try {
        await stripe.prices.list({ limit: 1 })
        return "working" as const
      } catch (error) {
        const refused =
          error instanceof errors.StripeAuthenticationError ||
          error instanceof errors.StripePermissionError
        return refused ? ("refused" as const) : ("unreachable" as const)
      }
    },
  }
}

export type Connection = ReturnType<typeof openConnection>
