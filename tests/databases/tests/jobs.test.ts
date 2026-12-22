import assert from "node:assert/strict"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"

import {
  defineConfig,
  defineContract,
  defineLogger,
  defineModule,
  mutation,
} from "@def9/core"
import type { JobStore } from "@def9/core/adapters"
import {
  createApp,
  defineHandlers,
  defineJob,
  defineService,
} from "@def9/core/server"
import {
  onPostgres,
  openTestDatabase,
  testDatabase,
  testJobs,
} from "@def9/test-support"
import { z } from "zod"

import { testJobStore } from "../../../packages/def9/tests/support/job-store.ts"

const logger = defineLogger({ write() {} })

testJobStore(onPostgres ? "postgresJobs" : "sqliteJobs", async () => {
  const provider = testJobs()
  const database = await openTestDatabase()
  assert.ok(provider.migrations)
  await database.migrate(provider.migrations, {
    migrationTableName: "def9_jobs_migrations",
    migrationLockTableName: "def9_jobs_migrations_lock",
  })
  const store = (await provider.open({
    database,
    logger: createLoggerStub(),
  })) as JobStore
  return { ...store, close: () => database.close() }
})

function createLoggerStub() {
  const log = () => {}
  const stub = {
    trace: log,
    debug: log,
    info: log,
    warn: log,
    error: log,
    fatal: log,
    child: () => stub,
  }
  return stub
}

const mail = defineModule({
  id: "mail",
  contract: defineContract({
    operations: {
      send: mutation({
        auth: "public",
        input: z.object({ to: z.string() }),
        output: z.object({ id: z.string() }),
      }),
    },
  }),
})
const sent: string[] = []
const deliver = defineJob(mail, {
  input: z.object({ to: z.string() }),
  run: async ({ input }) => {
    sent.push(input.to)
  },
})
const outbox = defineService(mail, {
  setup: ({ jobs }) => ({
    send: (to: string) => jobs.enqueue(deliver, { to }),
  }),
})

function startMail(directory: string) {
  const app = createApp(
    defineConfig({
      logger,
      database: testDatabase({ directory }),
      jobs: { store: testJobs(), worker: false },
      modules: [mail],
    }),
    defineHandlers(
      mail,
      { send: ({ input, use }) => use(outbox).send(input.to) },
      { jobs: { deliver } }
    )
  )
  return app
}

test("queued jobs survive a restart and drift checks stay quiet", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "def9 jobs "))
  t.after(() => rm(root, { recursive: true, force: true }))
  const directory = root

  const first = startMail(directory)
  await first.start()
  await first.api(mail).asSystem("test").send({ to: "ada" })
  await first.close()

  const warnings: string[] = []
  const second = createApp(
    defineConfig({
      logger: defineLogger({
        write: ({ level, message }) => {
          if (level === "warn") warnings.push(message)
        },
      }),
      database: testDatabase({ directory }),
      migrations: "check",
      jobs: { store: testJobs(), worker: false },
      modules: [mail],
    }),
    defineHandlers(
      mail,
      { send: ({ input, use }) => use(outbox).send(input.to) },
      { jobs: { deliver } }
    )
  )
  await second.start()
  assert.equal(await second.jobs.run(), 1)
  assert.deepEqual(sent, ["ada"])
  assert.equal(await second.jobs.run(), 0)
  assert.deepEqual(warnings, [])
  await second.close()
})

test("a job queued inside a transaction is stored after the commit, and never after a rollback", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "def9 jobs "))
  t.after(() => rm(root, { recursive: true, force: true }))
  const atomic = defineService(mail, {
    setup: ({ jobs, transaction }) => ({
      async send(to: string) {
        let queued = ""
        await transaction(async () => {
          queued = (await jobs.enqueue(deliver, { to })).id
          if (to === "rollback") throw new Error("rolled back on purpose")
        })
        return { id: queued }
      },
    }),
  })
  const app = createApp(
    defineConfig({
      logger,
      database: testDatabase({ directory: root }),
      jobs: { store: testJobs(), worker: false },
      modules: [mail],
    }),
    defineHandlers(
      mail,
      { send: ({ input, use }) => use(atomic).send(input.to) },
      { jobs: { deliver } }
    )
  )
  await app.start()
  t.after(() => app.close())
  sent.length = 0
  const send = app.api(mail).asSystem("test").send
  await assert.rejects(send({ to: "rollback" }), /rolled back on purpose/)
  await send({ to: "commit" })
  assert.equal(await app.jobs.run(), 1)
  assert.deepEqual(sent, ["commit"])
})
