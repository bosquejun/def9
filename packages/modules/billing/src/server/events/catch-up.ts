import { defineJob, defineService } from "@def9/core/server"
import { z } from "zod"

import billing from "../../index.ts"
import { stripeEvents } from "../../stripe-events.ts"
import { eventsModel } from "../models.ts"
import { plansService } from "../plans/service.ts"
import { stateService } from "../state.ts"
import { stripeService } from "../stripe/service.ts"
import { inboxService } from "./inbox.ts"
import { processJob } from "./jobs.ts"

const minute = 60_000
const day = 24 * 60 * minute
/** Stripe forgets events after 30 days, so there is no use in keeping them. */
const keepMs = 30 * day
/** An event may still be on its way for this long. */
const onItsWayMs = 5 * minute
/** Stripe lists events by the second, and not always in order. */
const overlapMs = 60 * minute
const rowsAtOnce = 200

const cursorSchema = z.object({ until: z.iso.datetime() })

/** Finds what the webhook missed, once an hour. */
const catchUpService = defineService(billing, {
  lifetime: "module",
  setup: ({ model, use, jobs, logger }) => {
    const events = model(eventsModel)
    const stripe = use(stripeService)
    const state = use(stateService)
    const plans = use(plansService)
    const inbox = use(inboxService)
    const name = stripe.live ? "events.live" : "events.test"

    /** Asks Stripe what happened, in case it couldn't reach the app. */
    async function findMissed() {
      const until = Date.now() - onItsWayMs
      const cursor = await state.read(name, cursorSchema)
      const seconds = (time: number) => Math.floor(time / 1000)
      let missed = 0
      // The first time, there is nothing it could have missed yet.
      if (cursor) {
        const from = Date.parse(cursor.until) - overlapMs
        await stripe.call(async (api) => {
          const listed = api.events.list({
            types: [...stripeEvents],
            created: { gte: seconds(from), lt: seconds(until) },
            limit: 100,
          })
          for await (const event of listed) {
            if (await inbox.accept(event, "catch_up")) missed += 1
          }
        })
      }
      await state.write(name, { until: new Date(until).toISOString() })
      if (missed) {
        logger.warn(
          "Stripe had events that never reached the app. Check the webhook endpoint in Stripe.",
          { missed }
        )
      }
    }

    /** Queues what failed, and what waited too long for a job that was lost. */
    async function retryWaiting() {
      const before = new Date(Date.now() - 10 * minute).toISOString()
      const waiting = new Set<string | null>()
      for (const status of ["pending", "failed"] as const) {
        const rows = await events.findMany({
          select: ["stripeCustomerId", "updatedAt"],
          where: [
            ["live", stripe.live],
            ["status", status],
          ],
          orderBy: [["createdAt", "asc"]],
          limit: rowsAtOnce,
        })
        for (const { stripeCustomerId, updatedAt } of rows) {
          if (updatedAt < before) waiting.add(stripeCustomerId)
        }
      }
      for (const stripeCustomerId of waiting) {
        await jobs.enqueue(processJob, { stripeCustomerId })
      }
    }

    async function removeOld() {
      const before = new Date(Date.now() - keepMs).toISOString()
      for (;;) {
        const rows = await events.findMany({
          select: ["id", "createdAt"],
          orderBy: [["createdAt", "asc"]],
          limit: rowsAtOnce,
        })
        const old = rows.filter(({ createdAt }) => createdAt < before)
        for (const { id } of old) await events.delete(id)
        if (old.length < rowsAtOnce) return
      }
    }

    return {
      async run() {
        await removeOld()
        if (!stripe.ready) return
        await retryWaiting()
        await plans.refresh()
        await findMissed()
      },
    }
  },
})

/** Runs a few minutes past the hour, when Stripe is less busy. */
export const catchUpJob = defineJob(billing, {
  schedule: "17 * * * *",
  attempts: 3,
  backoffMs: 60_000,
  timeoutMs: 10 * minute,
  run: ({ use }) => use(catchUpService).run(),
})
