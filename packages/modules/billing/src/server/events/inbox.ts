import { defineService, UniqueConflictError } from "@def9/core/server"
import type Stripe from "stripe"

import billing from "../../index.ts"
import { eventsModel } from "../models.ts"
import { stripeService } from "../stripe/service.ts"
import { fromUnix } from "../time.ts"
import { processJob } from "./jobs.ts"

/** The events worth hearing about. Everything else is let through unread. */
export const customerEvents = [
  "customer.updated",
  "customer.deleted",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "customer.subscription.paused",
  "customer.subscription.resumed",
  "invoice.finalized",
  "invoice.paid",
  "invoice.payment_failed",
  "invoice.payment_action_required",
  "invoice.voided",
  "invoice.marked_uncollectible",
] as const satisfies Stripe.Event.Type[]
export const priceEvents = [
  "price.created",
  "price.updated",
  "price.deleted",
] as const satisfies Stripe.Event.Type[]
export const knownEvents: string[] = [...customerEvents, ...priceEvents]

/** Whose event it is: a customer's Stripe ID, or null for one about prices. */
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

/** Takes note of what Stripe says, and leaves the work for later. */
export const inboxService = defineService(billing, {
  lifetime: "module",
  setup: ({ model, use, jobs, appError }) => {
    const events = model(eventsModel)
    const stripe = use(stripeService)

    /**
     * Stores an event and queues the work. True for one that is new here.
     * Stripe repeats an event until it is accepted, so a repeat of one that
     * was handled changes nothing.
     */
    async function accept(event: Stripe.Event, source: "webhook" | "catch_up") {
      if (!knownEvents.includes(event.type)) return false
      const stripeCustomerId = subjectOf(event)
      if (stripeCustomerId === undefined) return false
      let isNew = true
      try {
        await events.create({
          id: event.id,
          live: event.livemode,
          type: event.type,
          stripeCustomerId,
          status: "pending",
          source,
          problem: null,
          occurredAt: fromUnix(event.created),
        })
      } catch (error) {
        if (!(error instanceof UniqueConflictError)) throw error
        isNew = false
        const earlier = await events.findById(event.id, { select: ["status"] })
        if (earlier?.status === "done") return false
      }
      await jobs.enqueue(processJob, { stripeCustomerId })
      return isNew
    }

    return {
      accept,

      async receive(body: string, signature: string | undefined) {
        const event = await stripe.readEvent(body, signature)
        if (!event) {
          throw appError(
            "INVALID_SIGNATURE",
            "The signature doesn't match. Check that the signing secret belongs to this webhook endpoint."
          )
        }
        if (event.livemode !== stripe.live) {
          throw appError(
            "WRONG_MODE",
            "This event is from the other mode. Use the test endpoint with a test key, and the live one with a live key."
          )
        }
        await accept(event, "webhook")
      },

      /** Handles an event again now. False when there is no such event. */
      async retry(id: string) {
        const event = await events.findById(id, {
          select: ["stripeCustomerId"],
          where: ["live", stripe.live],
        })
        if (!event) return false
        await events.update(id, { status: "pending", problem: null })
        const { stripeCustomerId } = event
        await jobs.enqueue(processJob, { stripeCustomerId })
        return true
      },
    }
  },
})
