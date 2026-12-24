import assert from "node:assert/strict"
import { test } from "node:test"

import { defineContract, defineModule, gap, mutation, query } from "@def9/core"
import {
  createModuleRunner,
  defineHandlers,
  defineService,
} from "@def9/core/server"
import {
  createOpenApiDocument,
  createRestAdapter,
  errorEnvelopeSchema,
} from "@def9/http"
import { z } from "zod"

test("a failing gap answers 500 GAP_FAILED, which OpenAPI documents", async () => {
  const output = z.object({ id: z.string() })
  const module = defineModule({
    id: "mail",
    contract: defineContract({
      gaps: { deliver: gap({ input: z.object({}), output }) },
      operations: {
        send: mutation({ auth: "public", input: z.object({}), output }),
      },
    }),
  })
  const mailer = defineService(module, {
    setup: ({ use }) => ({
      send: use(module.contract.gaps.deliver),
    }),
  })
  const runner = createModuleRunner(
    module,
    defineHandlers(
      module,
      { send: ({ use }) => use(mailer).send({}) },
      {
        gaps: {
          deliver: async () => {
            throw new Error("SMTP password expired")
          },
        },
      }
    )
  )
  const adapter = createRestAdapter(runner, { onError: () => {} })
  const response = await adapter.handle({
    method: "POST",
    url: "/api/v1/mails/send",
  })
  assert.equal(response.status, 500)
  const body = await response.json()
  const { error } = errorEnvelopeSchema.parse(body)
  assert.equal(error.code, "GAP_FAILED")
  assert.deepEqual(error.details, { gap: "mail.deliver" })
  // The binding's own message stays in the logs.
  assert.doesNotMatch(JSON.stringify(body), /SMTP/)

  const plain = defineModule({
    id: "plain",
    contract: defineContract({
      operations: {
        ping: query({
          auth: "public",
          input: z.object({}),
          output: z.object({ ok: z.boolean() }),
        }),
      },
    }),
  })
  const plainAdapter = createRestAdapter(
    createModuleRunner(
      plain,
      defineHandlers(plain, { ping: () => ({ ok: true }) })
    )
  )
  const { paths } = JSON.parse(
    JSON.stringify(createOpenApiDocument([adapter, plainAdapter]))
  )
  const failures = paths["/api/v1/mails/send"].post.responses[500]
  assert.match(failures.description, /GAP_FAILED/)
  assert.match(failures.description, /INTERNAL/)
  // Nothing extends the operation, so no extension can fail.
  assert.doesNotMatch(failures.description, /EXTENSION/)
  const ping = paths["/api/v1/plains/ping"].get.responses[500]
  assert.doesNotMatch(ping.description, /GAP_FAILED/)
})
