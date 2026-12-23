import Stripe from "stripe"
import { z } from "zod"

import {
  ProviderError,
  type ProviderClient,
  type ProviderEvent,
} from "../provider.ts"
import type { Connection } from "./connection.ts"
import { stripeEvents } from "./events.ts"
import { fromUnix } from "./time.ts"

const thinSchema = z.object({ object: z.literal("v2.core.event") })

/** Whether an event is in Stripe's short format, which only says what changed. */
function isThin(body: string) {
  try {
    return thinSchema.safeParse(JSON.parse(body)).success
  } catch {
    return false
  }
}

/** Whose event it is: a customer's ID, or null for one about prices. */
function subjectOf(event: Stripe.Event) {
  const object = event.data.object as {
    id?: string
    object?: string
    customer?: string | { id: string } | null
  }
  if (object.object === "price") return null
  if (object.object === "customer") return object.id
  const { customer } = object
  return typeof customer === "string" ? customer : customer?.id
}

/** Null for an event billing doesn't use, or that belongs to nobody. */
function toEvent(event: Stripe.Event): ProviderEvent | null {
  if (!stripeEvents.includes(event.type)) return null
  const customerId = subjectOf(event)
  if (customerId === undefined) return null
  return {
    id: event.id,
    type: event.type,
    live: event.livemode,
    customerId,
    occurredAt: fromUnix(event.created),
  }
}

const seconds = (time: Date) => Math.floor(time.getTime() / 1000)

/** What Stripe says happened, by its webhook or when it is asked. */
export function eventCalls(
  connection: Connection,
  webhookSecret: string | undefined
): Pick<ProviderClient, "readEvent" | "listEvents"> {
  async function verify(body: string, signature: string) {
    try {
      return await connection.verify(body, signature, webhookSecret ?? "")
    } catch (error) {
      if (error instanceof Stripe.errors.StripeSignatureVerificationError) {
        throw new ProviderError("not_signed", "Stripe didn't sign an event")
      }
      // The library checks the signature first, so Stripe did send this.
      if (!isThin(body)) throw error
      throw new ProviderError(
        "not_readable",
        "This event is thin, so it lacks what billing reads. In Stripe, add an endpoint with Snapshot as its payload format instead."
      )
    }
  }

  return {
    async readEvent({ body, headers }) {
      return toEvent(await verify(body, headers["stripe-signature"] ?? ""))
    },

    async *listEvents({ from, until }) {
      const created = { gte: seconds(from), lt: seconds(until) }
      let after: string | undefined
      for (;;) {
        const page = await connection.call((api) =>
          api.events.list({
            types: [...stripeEvents],
            created,
            limit: 100,
            starting_after: after,
          })
        )
        for (const event of page.data) {
          const known = toEvent(event)
          if (known) yield known
        }
        after = page.data.at(-1)?.id
        if (!page.has_more || !after) return
      }
    },
  }
}
