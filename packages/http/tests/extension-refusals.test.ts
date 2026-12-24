import assert from "node:assert/strict"
import { test } from "node:test"

import {
  before,
  defineConfig,
  defineContract,
  defineLogger,
  defineModule,
  mutation,
  query,
} from "@def9/core"
import { createApp, defineHandlers } from "@def9/core/server"
import {
  createOpenApiDocument,
  createRestAdapter,
  errorEnvelopeSchema,
} from "@def9/http"
import { z } from "zod"

const output = z.object({ ok: z.boolean() })
const seats = defineModule({
  id: "seats",
  contract: defineContract({
    operations: {
      book: mutation({
        auth: "public",
        input: z.object({ name: z.string().min(1) }),
        output,
      }),
      status: query({ auth: "public", input: z.object({}), output }),
    },
  }),
})
const quota = defineModule({
  id: "quota",
  contract: defineContract({ operations: {} }),
  adds: { seatLimit: before(seats, "book") },
})

async function start() {
  const app = createApp(
    defineConfig({
      modules: [seats(), quota()],
      logger: defineLogger({ write() {} }),
    }),
    defineHandlers(seats, {
      book: () => ({ ok: true }),
      status: () => ({ ok: true }),
    }),
    defineHandlers(
      quota,
      {},
      {
        adds: {
          seatLimit({ input, refuse }) {
            if (input.name === "late") refuse("Every seat is taken.")
            if (input.name === "crash")
              throw new Error("quota database is gone")
          },
        },
      }
    )
  )
  await app.start()
  return createRestAdapter(app.modules[0], { onError: () => {} })
}

test("a refusal answers 403 EXTENSION_REFUSED with its reason", async () => {
  const adapter = await start()
  const book = async (body: object) => {
    const response = await adapter.handle({
      method: "POST",
      url: "/api/v1/seats/book",
      body,
    })
    const text = await response.text()
    return { status: response.status, text, body: JSON.parse(text) }
  }
  assert.equal((await book({ name: "early" })).status, 200)

  const refused = await book({ name: "late" })
  assert.equal(refused.status, 403)
  const { error } = errorEnvelopeSchema.parse(refused.body)
  assert.equal(error.code, "EXTENSION_REFUSED")
  assert.equal(error.message, "Every seat is taken.")
  assert.deepEqual(error.details, { extension: "quota.seatLimit" })

  const failed = await book({ name: "crash" })
  assert.equal(failed.status, 500)
  assert.equal(failed.body.error.code, "EXTENSION_FAILED")
  assert.deepEqual(failed.body.error.details, { extension: "quota.seatLimit" })
  // What went wrong stays in the logs.
  assert.doesNotMatch(failed.text, /database/)

  // Bad input is refused by the operation itself, before any extension sees it.
  assert.equal((await book({ name: "" })).body.error.code, "VALIDATION_FAILED")
})

test("OpenAPI documents a refusal where an extension can give one", async () => {
  const { paths } = JSON.parse(
    JSON.stringify(createOpenApiDocument([await start()]))
  )
  const { responses } = paths["/api/v1/seats/book"].post
  // A write can also be refused for its origin, with the same status.
  assert.match(responses[403].description, /EXTENSION_REFUSED/)
  assert.match(responses[500].description, /EXTENSION_FAILED/)
  assert.doesNotMatch(responses[500].description, /GAP_FAILED/)
  const status = paths["/api/v1/seats/status"].get.responses
  assert.equal(status[403], undefined)
  assert.doesNotMatch(status[500].description, /EXTENSION/)
})
