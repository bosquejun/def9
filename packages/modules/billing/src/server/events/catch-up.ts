import { defineJob, defineService } from "@def9/core/server"
import { z } from "zod"

import billing from "../../index.ts"
import { eventsModel } from "../models.ts"
import { plansService } from "../plans/service.ts"
import { stateService } from "../state.ts"
import { providerService } from "../provider.ts"
import { inboxService } from "./inbox.ts"
import { processJob } from "./jobs.ts"

const minute = 60_000
const day = 24 * 60 * minute
/** Long enough to look into a problem. Stripe forgets events by then too. */
const keepMs = 30 * day
/** An event may still be on its way for this long. */
const onItsWayMs = 5 * minute
/** Providers list events by the second, and not always in order. */
const overlapMs = 60 * minute
const rowsAtOnce = 200

const cursorSchema = z.object({ until: z.iso.datetime() })

/** Finds what the webhook missed, once an hour. */
const catchUpService = defineService(billing, {
  lifetime: "module",
  setup: ({ model, use, jobs, logger }) => {
    const events = model(eventsModel)
    const provider = use(providerService)
    const state = use(stateService)
    const plans = use(plansService)
    const inbox = use(inboxService)

    /** Asks the provider what happened, in case it couldn't reach the app. */
    async function findMissed() {
      const until = Date.now() - onItsWayMs
      const cursor = await state.read("events", cursorSchema)
      let missed = 0
      // The first time, there is nothing it could have missed yet.
      if (cursor) {
        const from = Date.parse(cursor.until) - overlapMs
        await provider.call(async (client) => {
          const listed = client.listEvents({
            from: new Date(from),
            until: new Date(until),
          })
          for await (const event of listed) {
            if (await inbox.accept(event, "catch_up")) missed += 1
          }
        })
      }
      await state.write("events", { until: new Date(until).toISOString() })
      if (missed) {
        logger.warn(
          `${provider.name} had events that never reached the app. Check the webhook endpoint there.`,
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
          select: ["providerCustomerId", "updatedAt"],
          where: [...provider.owned, ["status", status]],
          orderBy: [["createdAt", "asc"]],
          limit: rowsAtOnce,
        })
        for (const { providerCustomerId, updatedAt } of rows) {
          if (updatedAt < before) waiting.add(providerCustomerId)
        }
      }
      for (const providerCustomerId of waiting) {
        await jobs.enqueue(processJob, { providerCustomerId })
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
        if (!provider.ready) return
        await retryWaiting()
        await plans.refresh()
        await findMissed()
      },
    }
  },
})

/** Runs a few minutes past the hour, when providers are less busy. */
export const catchUpJob = defineJob(billing, {
  schedule: "17 * * * *",
  attempts: 3,
  backoffMs: 60_000,
  timeoutMs: 10 * minute,
  run: ({ use }) => use(catchUpService).run(),
})
