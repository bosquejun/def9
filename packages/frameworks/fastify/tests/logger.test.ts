import assert from "node:assert/strict"
import { Writable } from "node:stream"
import { test } from "node:test"

import { defineConfig, defineContract, defineModule, query } from "@def9/core"
import { pinoLogger } from "@def9/core/adapters"
import { createApp, defineHandlers } from "@def9/core/server"
import { fastify } from "@def9/fastify"
import { errorEnvelopeSchema, successEnvelopeSchema } from "@def9/http"
import Fastify from "fastify"
import { z } from "zod"

test("Fastify and Def9 send structured logs through a configured Pino logger", async (t) => {
  const records: {
    framework?: string
    msg: string
    moduleId?: string
    operation?: string
    requestId?: string
    level: number
    path?: string
    err?: { message: string }
    status?: number
    durationMs?: number
  }[] = []
  const stream = new Writable({
    write(chunk, _encoding, done) {
      records.push(JSON.parse(chunk.toString()))
      done()
    },
  })
  const hostWithPino = Fastify({ logger: { stream } })
  t.after(() => hostWithPino.close())
  const report = defineModule({
    id: "report",
    contract: defineContract({
      operations: {
        healthy: query({
          auth: "public",
          input: z.object({}),
          output: z.object({ ok: z.boolean() }),
        }),
        broken: query({
          auth: "public",
          input: z.object({}),
          output: z.object({ ok: z.boolean() }),
        }),
      },
    }),
  })
  const handlers = defineHandlers(report, {
    healthy: () => ({ ok: true }),
    broken: ({ logger }) => {
      logger.info("Inside the operation")
      throw new Error("Expected test error")
    },
  })
  const app = createApp(
    defineConfig({
      modules: [report()],
      framework: fastify({ port: 0 }),
      logger: pinoLogger(hostWithPino.log),
    }),
    handlers
  )
  t.after(() => app.close())
  const address = await app.start()
  const healthy = await fetch(
    `${address}/api/v1/reports/healthy?secret=query-value`
  )
  assert.equal(healthy.status, 200)
  assert.deepEqual(successEnvelopeSchema.parse(await healthy.json()).data, {
    ok: true,
  })
  const response = await fetch(
    `${address}/api/v1/reports/broken?secret=query-value`
  )
  const body = errorEnvelopeSchema.parse(await response.json())
  assert.equal(response.status, 500)

  assert.ok(
    records.some(
      (record) =>
        record.framework === "fastify" &&
        record.msg.startsWith("Server listening")
    )
  )
  const operation = records.find(
    (record) => record.msg === "Inside the operation"
  )
  assert.ok(operation)
  assert.equal(operation.moduleId, "report")
  assert.equal(operation.operation, "broken")
  assert.equal(operation.requestId, body.error.requestId)
  const failure = records.find((record) => record.level === 50)
  assert.ok(failure?.err)
  assert.equal(failure.requestId, operation.requestId)
  assert.equal(failure.path, "/api/v1/reports/broken")
  assert.equal(failure.err.message, "Expected test error")
  const completed = records.filter((record) =>
    record.msg.startsWith("GET /api/v1/reports/")
  )
  assert.deepEqual(
    completed.map(({ status, operation }) => ({ status, operation })),
    [
      { status: 200, operation: "healthy" },
      { status: 500, operation: "broken" },
    ]
  )
  assert.ok(
    completed.every(
      ({ level, durationMs }) =>
        level === 30 && typeof durationMs === "number" && durationMs >= 0
    )
  )
  assert.equal(completed[1].requestId, body.error.requestId)
  assert.ok(
    records.every((record) => !JSON.stringify(record).includes("query-value"))
  )
})
