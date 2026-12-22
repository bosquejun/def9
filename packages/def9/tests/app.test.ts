import assert from "node:assert/strict"
import { test } from "node:test"

import { defineConfig, defineModule } from "@def9/core"
import {
  createApp,
  defineHandlers,
  defineServerModule,
} from "@def9/core/server"
import { ZodError } from "zod"

import { feedback, handlers } from "./support/feedback.ts"

test("createApp assembles each configured module with its own handlers", async () => {
  const other = defineModule({ ...feedback, id: "other" })
  const otherHandlers = defineHandlers(other, {
    getTop: () => [{ title: "Other feedback" }],
  })
  const config = defineConfig({ modules: [feedback, other] })
  const app = createApp(config, otherHandlers, handlers)

  assert.deepEqual(
    app.modules.map(({ id }) => id),
    ["feedback", "other"]
  )
  assert.deepEqual(await app.modules[1].invoke("getTop", {}), {
    kind: "success",
    data: [{ title: "Other feedback" }],
  })
  assert.throws(() => createApp(config, handlers), /Missing handler for other/)
  assert.throws(
    // @ts-expect-error These handlers belong to a module the app did not install.
    () => createApp(defineConfig({ modules: [feedback] }), otherHandlers),
    /Module other is missing from the app config/
  )
})

test("start opens the configured database, sets up handlers, and mounts the framework once", async () => {
  const steps: string[] = []
  const app = createApp(
    defineConfig({
      modules: [feedback],
      database: {
        open() {
          steps.push("open")
          return {
            title: "Stored feedback",
            close() {
              steps.push("close database")
            },
          }
        },
      },
      setup: ({ database }) => {
        steps.push("setup")
        return [
          defineHandlers(feedback, {
            getTop: () => [{ title: database.title }],
          }),
        ]
      },
      framework: {
        create: () => ({
          async mount(modules) {
            steps.push("mount")
            assert.deepEqual(await modules[0].invoke("getTop", {}), {
              kind: "success",
              data: [{ title: "Stored feedback" }],
            })
          },
          start() {
            steps.push("listen")
            return "http://localhost:3000"
          },
          close() {
            steps.push("close framework")
          },
        }),
      },
    })
  )

  assert.throws(() => app.modules, /Start the app/)
  const start = app.start()
  assert.equal(app.start(), start)
  assert.equal(await start, "http://localhost:3000")
  assert.equal(app.modules[0].id, "feedback")
  await Promise.all([app.close(), app.close()])
  assert.deepEqual(steps, [
    "open",
    "setup",
    "mount",
    "listen",
    "close framework",
    "close database",
  ])
})

test("a mounting failure closes the framework and database without listening", async () => {
  const steps: string[] = []
  const app = createApp(
    defineConfig({
      modules: [],
      database: {
        open: () => ({
          close() {
            steps.push("close database")
          },
        }),
      },
      framework: {
        create: () => ({
          mount() {
            throw new Error("route collision")
          },
          start() {
            assert.fail("Listening after a failed mount")
          },
          close() {
            steps.push("close framework")
          },
        }),
      },
    })
  )

  await assert.rejects(app.start(), /route collision/)
  await app.close()
  assert.deepEqual(steps, ["close framework", "close database"])
})

test("a server module can supply its own database and handlers", async () => {
  let closed = false
  const serverModule = defineServerModule(feedback, {
    database: {
      open: () => ({
        title: "Module feedback",
        close: () => {
          closed = true
        },
      }),
    },
    setup: ({ database }) => [
      defineHandlers(feedback, { getTop: () => [{ title: database.title }] }),
    ],
  })
  const app = createApp(defineConfig({ modules: [serverModule] }))
  await app.start()
  assert.deepEqual(await app.modules[0].invoke("getTop", {}), {
    kind: "success",
    data: [{ title: "Module feedback" }],
  })
  await app.close()
  assert.equal(closed, true)
  // @ts-expect-error The setup hook is deliberately invalid.
  assert.throws(() => defineServerModule(feedback, { setup: null }), ZodError)
})

test("one installed module supplies the auth provider", async () => {
  const provider = {
    resolve: () => ({ id: "caller" }),
    hasPermission: async () => true,
  }
  const other = defineModule({ ...feedback, id: "other" })
  assert.throws(
    () =>
      defineConfig({
        modules: [
          defineServerModule(feedback, { auth: provider }),
          defineServerModule(other, { auth: provider }),
        ],
      }),
    (error) =>
      error instanceof ZodError &&
      error.issues[0].message ===
        "Modules feedback and other both provide an auth provider. Install one auth module."
  )
  assert.throws(
    // @ts-expect-error An app config cannot supply auth directly.
    () => defineConfig({ modules: [feedback], auth: provider }),
    ZodError
  )

  // An entry that only supplies auth still gets its handlers the usual way.
  const app = createApp(
    defineConfig({
      modules: [defineServerModule(feedback, { auth: provider }), other],
    }),
    handlers,
    defineHandlers(other, { getTop: () => [] })
  )
  await app.start()
  assert.deepEqual(await app.modules[0].invoke("getTop", { limit: 1 }), {
    kind: "success",
    data: [{ title: "Dark mode" }],
  })
  await app.close()
})
