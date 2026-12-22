import assert from "node:assert/strict"
import { test } from "node:test"

import { defineContract, defineModule, query } from "@def9/core"
import { createModuleRunner, defineHandlers } from "@def9/core/server"
import { createRestAdapter, type RestErrorContext } from "@def9/http"
import { z } from "zod"

const failure = new Error("pepper k1 is not configured")
const module = defineModule({
  id: "report",
  contract: defineContract({
    operations: {
      broken: query({
        auth: "public",
        input: z.object({}),
        output: z.object({ ok: z.boolean() }),
      }),
    },
  }),
})
const runner = createModuleRunner(
  module,
  defineHandlers(module, {
    broken: () => {
      throw failure
    },
  })
)
const request = { method: "GET", url: "/api/v1/reports/broken?x=1" }

test("unexpected errors reach onError with the request ID the 500 response carries", async () => {
  const reports: { error: unknown; context: RestErrorContext }[] = []
  const adapter = createRestAdapter(runner, {
    onError: (error, context) => reports.push({ error, context }),
  })
  const response = await adapter.handle(request)
  assert.equal(response.status, 500)
  const body = await response.json()
  assert.equal(body.error.code, "INTERNAL")
  assert.equal(body.error.message, "Internal server error")
  assert.deepEqual(reports, [
    {
      error: failure,
      context: {
        requestId: body.error.requestId,
        moduleId: "report",
        operation: "broken",
        method: "GET",
        path: "/api/v1/reports/broken",
      },
    },
  ])
  assert.equal(response.headers.get("x-request-id"), body.error.requestId)
})

test("a failing reporter leaves the 500 response unchanged", async () => {
  const adapter = createRestAdapter(runner, {
    onError: () => {
      throw new Error("logger down")
    },
  })
  const response = await adapter.handle(request)
  assert.equal(response.status, 500)
  assert.equal((await response.json()).error.code, "INTERNAL")
})

test("by default the error and its request ID go to standard error", async (t) => {
  const lines: unknown[][] = []
  t.mock.method(console, "error", (...args: unknown[]) => lines.push(args))
  const response = await createRestAdapter(runner).handle(request)
  const { requestId } = (await response.json()).error
  assert.equal(lines.length, 1)
  assert.equal(
    lines[0][0],
    `Def9 GET /api/v1/reports/broken (report.broken) failed with request ID ${requestId}:`
  )
  assert.equal(lines[0][1], failure)
})
