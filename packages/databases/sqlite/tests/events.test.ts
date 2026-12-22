import assert from "node:assert/strict"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"

import {
  defineConfig,
  defineContract,
  defineLogger,
  defineModule,
  event,
  mutation,
  on,
} from "@def9/core"
import { createApp, defineHandlers, defineService } from "@def9/core/server"
import { sqlite, sqliteJobs } from "@def9/sqlite"
import { z } from "zod"

const orders = defineModule({
  id: "orders",
  contract: defineContract({
    events: { placed: event({ payload: z.object({ orderId: z.string() }) }) },
    operations: {
      place: mutation({
        auth: "public",
        input: z.object({ orderId: z.string() }),
        output: z.object({ eventId: z.string() }),
      }),
    },
  }),
})

const placing = defineService(orders, {
  setup: ({ events, transaction }) => ({
    async place(orderId: string) {
      let eventId = ""
      await transaction(async () => {
        eventId = (
          await events.emit(orders.contract.events.placed, { orderId })
        ).id
        if (orderId === "rollback") throw new Error("rolled back on purpose")
      })
      return { eventId }
    },
  }),
})

test("an event emitted in a transaction reaches listeners after the commit, and never after a rollback", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "def9 events "))
  t.after(() => rm(root, { recursive: true, force: true }))
  const received: string[] = []
  const app = createApp(
    defineConfig({
      logger: defineLogger({ write() {} }),
      database: sqlite({ filename: join(root, "app.sqlite") }),
      jobs: { store: sqliteJobs(), worker: false },
      modules: [orders],
      listeners: [
        on(orders.contract.events.placed, {
          name: "shipOrder",
          run: async ({ orderId }) => {
            received.push(orderId)
          },
        }),
      ],
    }),
    defineHandlers(orders, {
      place: ({ input, use }) => use(placing).place(input.orderId),
    })
  )
  await app.start()
  t.after(() => app.close())
  const place = app.api(orders).asSystem("test").place
  await assert.rejects(place({ orderId: "rollback" }), /rolled back on purpose/)
  await place({ orderId: "o1" })
  assert.equal(await app.jobs.run(), 1)
  assert.deepEqual(received, ["o1"])
})
