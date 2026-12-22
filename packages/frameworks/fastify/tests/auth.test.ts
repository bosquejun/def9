import assert from "node:assert/strict"
import { test } from "node:test"

import {
  defineConfig,
  defineContract,
  defineModule,
  definePermissions,
  query,
} from "@def9/core"
import {
  createApp,
  defineHandlers,
  defineServerModule,
} from "@def9/core/server"
import { mountFastify } from "@def9/fastify"
import { createOpenApiDocument, createRestAdapter } from "@def9/http"
import Fastify from "fastify"
import { z } from "zod"

test("HTTP and in-process calls enforce the same module permission", async (t) => {
  const permissions = definePermissions({
    entries: { read: { description: "Read report entries" } },
  })
  const module = defineModule({
    id: "report",
    contract: defineContract({
      permissions,
      operations: {
        readEntry: query({
          path: "/",
          auth: permissions.entries.read,
          input: z.object({ title: z.string().trim().min(1) }),
          output: z.object({ title: z.string(), userId: z.string() }),
        }),
      },
    }),
  })
  const owner = { id: "owner" }
  const guest = { id: "guest" }
  const config = defineConfig({
    modules: [
      defineServerModule(module, {
        auth: {
          resolve({ authorization, cookie }) {
            if (authorization === "Bearer owner") return owner
            if (cookie === "session=guest") return guest
            return null
          },
          async hasPermission(user, name) {
            assert.equal(name, "report:entries.read")
            return user.id === owner.id
          },
        },
      }),
    ],
  })
  let calls = 0
  const app = createApp(
    config,
    defineHandlers(module, {
      readEntry: ({ input, authUser }) => {
        calls++
        return { ...input, userId: authUser.id, internal: true }
      },
    })
  )
  const host = Fastify()
  t.after(async () => {
    await host.close()
    await app.close()
  })
  await app.start()
  const [runner] = app.modules
  const adapter = createRestAdapter(runner)
  mountFastify(host, adapter)
  const document = JSON.parse(JSON.stringify(createOpenApiDocument([adapter])))
  const { responses } = document.paths["/api/v1/reports"].get
  for (const [status, code] of [
    [401, "UNAUTHENTICATED"],
    [403, "FORBIDDEN"],
  ]) {
    const schema = responses[status].content["application/json"].schema
    assert.equal(schema.$ref, `#/components/schemas/ErrorEnvelope.${code}`)
    assert.equal(
      document.components.schemas[`ErrorEnvelope.${code}`].properties.error
        .properties.code.const,
      code
    )
  }
  const url = "/api/v1/reports?title=%20summary%20&user=owner"
  const request = (headers?: Record<string, string>, path = url) =>
    host.inject({ url: path, headers })
  assert.equal(
    (await request({ authorization: "Bearer owner" }, "/api/v1/reports"))
      .statusCode,
    400
  )
  const anonymous = await request({})
  assert.equal(anonymous.statusCode, 401)
  assert.equal(anonymous.json().error.code, "UNAUTHENTICATED")
  const denied = await request({ cookie: "session=guest" })
  assert.equal(denied.statusCode, 403)
  assert.equal(denied.json().error.code, "FORBIDDEN")
  assert.equal(
    (await runner.invoke("readEntry", { title: "summary" })).kind,
    "unauthenticated"
  )
  assert.equal(
    (
      await runner.invoke(
        "readEntry",
        { title: "summary" },
        { authUser: guest }
      )
    ).kind,
    "forbidden"
  )
  assert.equal(
    (await runner.invoke("readEntry", {}, { authUser: owner })).kind,
    "invalid_input"
  )
  assert.equal(calls, 0)
  const allowed = await request({ authorization: "Bearer owner" })
  const internal = await runner.invoke(
    "readEntry",
    { title: " summary " },
    { authUser: owner }
  )
  assert.equal(allowed.statusCode, 200)
  assert.deepEqual(allowed.json(), {
    data: { title: "summary", userId: "owner" },
    error: null,
    meta: null,
  })
  assert.deepEqual(internal, { kind: "success", data: allowed.json().data })
  assert.equal(calls, 2)
})
