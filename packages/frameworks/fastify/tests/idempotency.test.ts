import assert from "node:assert/strict"
import { test, type TestContext } from "node:test"

import {
  defineConfig,
  defineContract,
  defineEntity,
  defineLogger,
  defineModule,
  error,
  mutation,
} from "@def9/core"
import { addEntityColumns, type Migration } from "@def9/core/migrations"
import {
  createApp,
  defineAuthProvider,
  defineHandlers,
  defineModel,
  defineService,
} from "@def9/core/server"
import { fastify } from "@def9/fastify"
import { createOpenApiDocument, createRestAdapter } from "@def9/http"
import { sqlite } from "@def9/sqlite"
import { z } from "zod"

const Order = defineEntity({ schema: { item: z.string() }, idPrefix: "ord" })
const input = z.object({ item: z.string() })
const orders = defineModule({
  id: "orders",
  contract: defineContract({
    entity: Order,
    errors: { SOLD_OUT: error({ kind: "conflict", message: "Sold out" }) },
    operations: {
      place: mutation({
        path: "/",
        idempotent: true,
        rateLimit: { max: 20, window: "1m" },
        input,
        output: Order,
        errors: ["SOLD_OUT"],
      }),
      preview: mutation({ input, output: Order }),
    },
  }),
  authProvider: async (): Promise<{ default: unknown }> => ({
    default: defineAuthProvider(orders, () => ({
      resolve: ({ authorization }) =>
        authorization ? { id: authorization } : null,
      hasPermission: () => true,
    })),
  }),
  migrations: async () => ({
    default: {
      "0001_init": {
        async up(db) {
          await db.schema
            .createTable("orders")
            .$call(addEntityColumns)
            .addColumn("item", "text", (column) => column.notNull())
            .execute()
        },
      } satisfies Migration,
    },
  }),
})
const model = defineModel(orders)
const service = defineService(orders, {
  setup: ({ model: access }) => access(model),
})

async function start(t: TestContext) {
  const gate: { hold?: Promise<void>; reached?: () => void } = {}
  const logs: string[] = []
  const app = createApp(
    defineConfig({
      framework: fastify({ port: 0 }),
      database: sqlite({ filename: ":memory:" }),
      logger: defineLogger({
        write({ level, message, fields }) {
          if (level === "error") logs.push(`${message} ${String(fields.err)}`)
        },
      }),
      modules: [orders()],
    }),
    defineHandlers(orders, {
      async place({ use, input, error }) {
        gate.reached?.()
        await gate.hold
        if (input.item === "sold out") throw error("SOLD_OUT")
        if (input.item === "broken") throw new Error("internal detail")
        return use(service).create(input)
      },
      preview: ({ use, input }) => use(service).create(input),
    })
  )
  t.after(() => app.close())
  const address = await app.start()

  async function place(key: string | undefined, item = "book", path = "") {
    const response = await fetch(`${address}/api/v1/orders${path}`, {
      method: "POST",
      headers: {
        authorization: "alice",
        "content-type": "application/json",
        ...(key === undefined ? {} : { "idempotency-key": key }),
      },
      body: JSON.stringify({ item }),
    })
    const { data, error } = JSON.parse(await response.text())
    return {
      status: response.status,
      replayed: response.headers.get("idempotent-replayed"),
      location: response.headers.get("location"),
      retryAfter: response.headers.get("retry-after"),
      data,
      error,
    }
  }
  return { app, gate, logs, place }
}

test("a repeated request gets the first response again", async (t) => {
  const { place } = await start(t)
  const first = await place("a")
  assert.equal(first.status, 201)
  assert.equal(first.replayed, null)
  assert.equal(first.location, `/api/v1/orders/${first.data.id}`)
  assert.deepEqual(await place("a"), { ...first, replayed: "true" })
  assert.notEqual((await place("b")).data.id, first.data.id)
  assert.notEqual((await place(undefined)).data.id, first.data.id)

  const refused = await place("c", "sold out")
  assert.equal(refused.status, 409)
  assert.equal(refused.error.code, "SOLD_OUT")
  const again = await place("c", "sold out")
  assert.equal(again.replayed, "true")
  assert.equal(again.error.code, "SOLD_OUT")
  // The failure belongs to the first request, and this is another one.
  assert.notEqual(again.error.requestId, refused.error.requestId)
})

test("a key that can't be honored has a status and code of its own", async (t) => {
  const { place, gate } = await start(t)
  const codeOf = async (...args: Parameters<typeof place>) => {
    const { status, error } = await place(...args)
    return [status, error?.code]
  }
  assert.deepEqual(await codeOf("a", "book", "/preview"), [
    400,
    "IDEMPOTENCY_NOT_SUPPORTED",
  ])
  assert.deepEqual(await codeOf("two words"), [400, "IDEMPOTENCY_KEY_INVALID"])
  await place("used")
  assert.deepEqual(await codeOf("used", "pen"), [422, "IDEMPOTENCY_KEY_REUSED"])

  let release!: () => void
  gate.hold = new Promise((resolve) => (release = resolve))
  const running = new Promise<void>((resolve) => (gate.reached = resolve))
  const slow = place("slow")
  await running
  const early = await place("slow")
  assert.deepEqual(
    [early.status, early.error.code, early.retryAfter],
    [409, "REQUEST_IN_PROGRESS", "1"]
  )
  release()
  assert.equal((await slow).status, 201)
})

test("an unexpected error says the outcome is unknown, and is logged once", async (t) => {
  const { place, logs } = await start(t)
  for (let tries = 0; tries < 2; tries++) {
    const { status, error } = await place("a", "broken")
    assert.equal(status, 500)
    assert.equal(error.code, "OUTCOME_UNKNOWN")
    assert.deepEqual(error.details, { saved: false })
    assert.doesNotMatch(JSON.stringify(error), /internal detail/)
  }
  assert.equal(logs.length, 1)
  assert.match(logs[0], /internal detail/)
})

test("repeats count towards the rate limit", async (t) => {
  const { place } = await start(t)
  const statuses = new Set<number>()
  for (let sent = 0; sent < 21; sent++) statuses.add((await place("a")).status)
  assert.deepEqual([...statuses], [201, 429])
})

test("OpenAPI documents the header and what it can answer", async (t) => {
  const { app } = await start(t)
  const [runner] = app.modules
  const { paths } = createOpenApiDocument([createRestAdapter(runner)])
  const operation = (path: string) =>
    paths[path].post as {
      parameters?: { name: string; in: string; required: boolean }[]
      responses: Record<string, { description: string; headers: object }>
    }
  const place = operation("/api/v1/orders")
  assert.deepEqual(
    place.parameters?.map(({ name, in: place, required }) => [
      name,
      place,
      required,
    ]),
    [["Idempotency-Key", "header", false]]
  )
  assert.ok("Idempotent-Replayed" in place.responses[201].headers)
  for (const [status, code] of [
    [400, "IDEMPOTENCY_KEY_INVALID"],
    [409, "REQUEST_IN_PROGRESS"],
    [422, "IDEMPOTENCY_KEY_REUSED"],
    [500, "OUTCOME_UNKNOWN"],
  ] as const) {
    assert.match(place.responses[status].description, new RegExp(code))
  }
  const preview = operation("/api/v1/orders/preview")
  assert.equal(preview.parameters, undefined)
  assert.equal(preview.responses[422], undefined)
})
