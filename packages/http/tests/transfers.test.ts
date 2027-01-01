import { test } from "node:test"
import assert from "node:assert/strict"
import {
  createOpenApiDocument,
  createRestAdapter,
  createFetchHost,
} from "@def9/http"
import { createLogger } from "@def9/core/server"
import { fetchFramework } from "./support/fetch-provider.ts"
import { fileApp, testTransfers } from "./support/transfers.ts"
testTransfers("Fetch", fetchFramework)

test("authentication precedes the first pull", async (t) => {
  let pulled = false
  const body = new ReadableStream(
    {
      pull(controller) {
        pulled = true
        controller.close()
      },
    },
    { highWaterMark: 0 }
  )
  const app = fileApp()
  t.after(() => app.close())
  await app.start()
  const host = createFetchHost(app.modules, { logger: createLogger() })
  const answer = await host(
    new Request("https://example.org/api/v1/files/private-file", {
      body,
      method: "POST",
      duplex: "half",
    } as RequestInit),
    { host: "example.org", secure: true }
  )
  assert.equal(answer.status, 401)
  assert.equal(pulled, false)
})

test("the API reference describes bytes separately from JSON", async (t) => {
  const app = fileApp()
  t.after(() => app.close())
  await app.start()
  const { paths } = createOpenApiDocument(
    app.modules.map((runner) => createRestAdapter(runner))
  )
  const path = paths["/api/v1/files/{id}"]
  assert.deepEqual(Reflect.get(path.put, "requestBody").content, {
    "application/octet-stream": {},
  })
  assert.deepEqual(Reflect.get(path.get, "responses")["2XX"].content, {
    "*/*": {},
  })
  assert.deepEqual(
    Reflect.get(path.get, "parameters").map((p: { name: string }) => p.name),
    ["id"]
  )
})

test("the adapter counts actual bytes even if the declared size is smaller", async (t) => {
  const app = fileApp()
  t.after(() => app.close())
  await app.start()
  const adapter = createRestAdapter(app.modules[0])
  let cancelled = false
  const body = new ReadableStream({
    pull(controller) {
      controller.enqueue(new Uint8Array(600_000))
    },
    cancel() {
      cancelled = true
    },
  })
  const response = await adapter.handle(
    new Request("https://example.org/api/v1/files/limited", {
      method: "POST",
      headers: { "content-length": "1" },
      body,
      duplex: "half",
    } as RequestInit)
  )
  assert.equal(response.status, 413)
  assert.equal(cancelled, true)
})
