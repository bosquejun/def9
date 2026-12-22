import assert from "node:assert/strict"
import { test } from "node:test"

import {
  defineConfig,
  defineContract,
  defineEnv,
  defineModule,
  envBoolean,
  envInt,
  query,
} from "@def9/core"
import { createApp, defineHandlers } from "@def9/core/server"
import { z, ZodError } from "zod"

const billingEnv = defineEnv({
  DEF9_BILLING_ENABLED: envBoolean.optional(),
  DEF9_BILLING_RETRIES: envInt({ min: 0, max: 10 }).optional(),
  DEF9_BILLING_KEY: z.string().min(32).meta({ secret: true }),
})
const contract = defineContract({
  operations: {
    status: query({
      auth: "public",
      input: z.object({}),
      output: z.object({ ok: z.boolean() }),
    }),
  },
})
const billing = defineModule({ id: "billing", contract, env: billingEnv })
const key = "k".repeat(32)

test("values() returns set, valid variables and leaves the rest to defaults", () => {
  assert.deepEqual(billingEnv.values({}), {})
  assert.deepEqual(
    billingEnv.values({
      DEF9_BILLING_ENABLED: "off",
      DEF9_BILLING_RETRIES: "",
      DEF9_BILLING_KEY: key,
    }),
    { DEF9_BILLING_ENABLED: false, DEF9_BILLING_KEY: key }
  )
  // An invalid value is left out here; config validation reports it.
  assert.deepEqual(billingEnv.values({ DEF9_BILLING_RETRIES: "99" }), {})
  assert.deepEqual(billingEnv.names, [
    "DEF9_BILLING_ENABLED",
    "DEF9_BILLING_RETRIES",
    "DEF9_BILLING_KEY",
  ])
  assert.throws(() => defineEnv({ "lower-case": z.string() }), ZodError)
})

test("check() names each bad or missing variable without echoing its value", () => {
  const issues = billingEnv.check({
    DEF9_BILLING_ENABLED: "maybe",
    DEF9_BILLING_RETRIES: "11",
    DEF9_BILLING_KEY: "hunter2-do-not-print",
  })
  assert.deepEqual(
    issues.map(({ name }) => name),
    ["DEF9_BILLING_ENABLED", "DEF9_BILLING_RETRIES", "DEF9_BILLING_KEY"]
  )
  assert.ok(!JSON.stringify(issues).includes("hunter2"))
  assert.deepEqual(
    billingEnv.check({}).map(({ name }) => name),
    ["DEF9_BILLING_KEY"]
  )
})

test("defineConfig reports every invalid variable from the app, providers, and modules at once", (t) => {
  const appEnv = defineEnv({ DEF9_APP_MODE: z.enum(["a", "b"]).optional() })
  const framework = {
    env: defineEnv({
      DEF9_FRAMEWORK_PORT: envInt({ min: 0, max: 9 }).optional(),
    }),
    create: () => ({ mount() {}, start: () => "", close() {} }),
  }
  const variables = {
    DEF9_APP_MODE: "c",
    DEF9_FRAMEWORK_PORT: "12",
    DEF9_BILLING_KEY: "short",
  }
  Object.assign(process.env, variables)
  t.after(() =>
    Object.keys(variables).forEach((name) => delete process.env[name])
  )
  assert.throws(
    () =>
      defineConfig({
        env: appEnv,
        framework,
        modules: [billing],
      }),
    (error) => {
      assert.ok(error instanceof ZodError)
      const names = error.issues
        .filter(({ path }) => path[0] === "env")
        .map(({ path }) => path[1])
      assert.deepEqual(names, [
        "DEF9_APP_MODE",
        "DEF9_FRAMEWORK_PORT",
        "DEF9_BILLING_KEY",
      ])
      assert.ok(!error.message.includes('"short"'))
      return true
    }
  )
  process.env.DEF9_APP_MODE = "a"
  process.env.DEF9_FRAMEWORK_PORT = "3"
  process.env.DEF9_BILLING_KEY = key
  assert.doesNotThrow(() =>
    defineConfig({ env: appEnv, framework, modules: [billing] })
  )
})

test("createApp warns about DEF9_ variables nothing declares", (t) => {
  const warnings: string[] = []
  t.mock.method(console, "warn", (message: string) => warnings.push(message))
  process.env.DEF9_BILLING_KEY = key
  process.env.DEF9_BILING_RETRIES = "3"
  t.after(() => {
    delete process.env.DEF9_BILLING_KEY
    delete process.env.DEF9_BILING_RETRIES
  })
  createApp(
    defineConfig({ modules: [billing] }),
    defineHandlers(billing, { status: () => ({ ok: true }) })
  )
  assert.equal(warnings.length, 1)
  assert.match(
    warnings[0],
    /^Def9: DEF9_BILING_RETRIES is set but not declared/
  )
})
