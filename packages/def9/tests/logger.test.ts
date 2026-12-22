import assert from "node:assert/strict"
import { test } from "node:test"

import {
  defineConfig,
  defineContract,
  defineLogger,
  defineModule,
  query,
} from "@def9/core"
import {
  createLogger,
  createApp,
  defineHandlers,
  defineServerModule,
  defineService,
} from "@def9/core/server"
import type { LogRecord } from "@def9/core/adapters"
import { z, ZodError } from "zod"

test("an app scopes its logger to modules, handlers, and both service lifetimes", async (t) => {
  const records: LogRecord[] = []
  const logger = defineLogger({ write: (record) => records.push(record) })
  const reports = defineModule({
    id: "report",
    contract: defineContract({
      operations: {
        read: query({
          auth: "public",
          input: z.object({}),
          output: z.object({ ok: z.boolean() }),
        }),
      },
    }),
  })
  const shared = defineService(reports, {
    lifetime: "module",
    setup: ({ logger }) => ({
      log() {
        logger.info("Shared service")
      },
    }),
  })
  const contextual = defineService(reports, {
    setup: ({ logger }) => ({
      log() {
        logger.info("Context service")
      },
    }),
  })
  const installed = defineServerModule(reports, {
    setup: ({ logger }) => {
      logger.info("Module setup")
      return [
        defineHandlers(reports, {
          read: async ({ logger, use }) => {
            logger.info("Handler")
            await Promise.resolve()
            use(contextual).log()
            use(shared).log()
            return { ok: true }
          },
        }),
      ]
    },
  })
  const app = createApp(
    defineConfig({
      modules: [installed],
      logger,
      setup: ({ logger }) => {
        logger.info("App setup")
        return []
      },
    })
  )
  t.after(() => app.close())
  await app.start()

  const [runner] = app.modules
  await Promise.all([
    runner.invoke("read", {}, undefined, { requestId: "req_first" }),
    runner.invoke("read", {}, undefined, { requestId: "req_second" }),
  ])

  const fields = (message: string) =>
    records
      .filter((record) => record.message === message)
      .map((record) => record.fields)
  const moduleFields = { moduleId: "report" }
  const operationFields = ["req_first", "req_second"].map((requestId) => ({
    ...moduleFields,
    operation: "read",
    requestId,
  }))
  assert.deepEqual(fields("App setup"), [{}])
  assert.deepEqual(fields("Module setup"), [moduleFields])
  assert.deepEqual(fields("Handler"), operationFields)
  assert.deepEqual(fields("Context service"), operationFields)
  assert.deepEqual(fields("Shared service"), [moduleFields, moduleFields])
})

test("logger adapters are validated and a failed write leaves application code running", () => {
  // @ts-expect-error The adapter is deliberately given a non-callable writer.
  assert.throws(() => defineLogger({ write: "logger" }), ZodError)
  // @ts-expect-error A configured logger requires a writer.
  assert.throws(() => defineConfig({ modules: [], logger: {} }), ZodError)
  const logger = createLogger(
    defineLogger({
      write() {
        throw new Error("destination unavailable")
      },
    })
  )
  assert.doesNotThrow(() => logger.error("Application is still running"))
})
