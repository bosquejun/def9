import assert from "node:assert/strict"
import { test } from "node:test"

import { defineLogger } from "@def9/core"
import { createApp } from "@def9/core/server"
import { createRestAdapter } from "@def9/http"
import { testDatabase } from "@def9/test-support"

import config from "../src/def9.config.ts"

test("a new app has one board that everyone shares", async (t) => {
  let token: string | undefined
  const app = createApp({
    ...config,
    framework: undefined,
    database: testDatabase(),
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
    cookie?: string,
    body?: object
  ) {
    const runner = app.modules.find((module) => module.id === id)
    assert.ok(runner)
    const headers = new Headers()
    if (cookie) headers.set("cookie", cookie)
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

  const admin = await call("auth", "auth/setup", undefined, {
    email: "admin@example.test",
    password: "test password for admin",
    token,
  })
  assert.equal(admin.status, 200)
  const member = await call("auth", "auth/sign-up", undefined, {
    email: "member@example.test",
    password: "test password for member",
  })
  assert.ok(admin.cookie && member.cookie)

  assert.equal((await call("feedback", "feedbacks")).status, 401)
  assert.deepEqual((await call("feedback", "feedbacks", admin.cookie)).data, [])
  // Nobody names a tenant, and everyone sees the same feedback.
  const created = await call("feedback", "feedbacks", admin.cookie, {
    title: "Dark mode",
  })
  assert.equal(created.status, 201)
  const { data } = await call("feedback", "feedbacks", member.cookie)
  assert.deepEqual(
    data.map(({ title }: { title: string }) => title),
    ["Dark mode"]
  )
  assert.equal(
    app.modules.some(({ id }) => id === "organizations"),
    false
  )
})
