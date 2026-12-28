import assert from "node:assert/strict"
import { test } from "node:test"

import { defineLogger } from "@def9/core"
import { createApp } from "@def9/core/server"
import { createRestAdapter } from "@def9/http"
import { testDatabase, testJobs } from "@def9/test-support"

import config from "../src/def9.config.ts"

test("a new app gives each organization its own empty board", async (t) => {
  let token: string | undefined
  const app = createApp({
    ...config,
    framework: undefined,
    database: testDatabase(),
    jobs: { store: testJobs() },
    logger: defineLogger({
      write({ message }) {
        token ??= /#token=(\S+)$/.exec(message)?.[1]
      },
    }),
  })
  t.after(() => app.close())
  await app.start()

  async function call(
    id: string,
    path: string,
    {
      cookie,
      tenant,
      body,
    }: { cookie?: string; tenant?: string; body?: object }
  ) {
    const runner = app.modules.find((module) => module.id === id)
    assert.ok(runner)
    const headers = new Headers()
    if (cookie) headers.set("cookie", cookie)
    if (tenant) headers.set("def9-tenant", tenant)
    const response = await createRestAdapter(runner).handle({
      url: "https://sample.test/api/v1/" + path,
      method: body ? "POST" : "GET",
      headers,
      body,
    })
    return {
      status: response.status,
      cookie: response.headers.get("set-cookie")?.split(";")[0],
      ...(await response.json()),
    }
  }

  // Nobody can sign up before the first admin exists.
  const admin = await call("auth", "auth/setup", {
    body: {
      email: "admin@example.test",
      password: "test password for admin",
      token,
    },
  })
  assert.equal(admin.status, 200)
  const { cookie } = await call("auth", "auth/sign-up", {
    body: { email: "owner@example.test", password: "test password for owner" },
  })
  assert.ok(cookie)
  const board = (tenant?: string, body?: object) =>
    call("feedback", "feedbacks", { cookie, tenant, body })
  const create = async (name: string) =>
    (await call("organizations", "organizations", { cookie, body: { name } }))
      .data.id as string

  assert.equal((await board()).error.code, "TENANT_REQUIRED")
  const alpha = await create("Alpha")
  const beta = await create("Beta")
  assert.deepEqual((await board(alpha)).data, [])
  assert.deepEqual((await board(beta)).data, [])

  const created = await board(alpha, { title: "Dark mode" })
  assert.equal(created.status, 201)
  assert.equal((await board(alpha)).data[0].title, "Dark mode")
  assert.deepEqual((await board(beta)).data, [])
  const elsewhere = await call("feedback", "feedbacks/" + created.data.id, {
    cookie,
    tenant: beta,
  })
  assert.equal(elsewhere.status, 404)

  // Each organization has a plan of its own, and starts on the free one.
  const account = await call("billing", "billing/account", {
    cookie,
    tenant: beta,
  })
  assert.equal(account.data?.plan.id, "free")
  assert.equal(
    (await call("billing", "billing/account", { cookie })).error.code,
    "TENANT_REQUIRED"
  )
})
