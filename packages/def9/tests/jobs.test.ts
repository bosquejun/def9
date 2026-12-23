import assert from "node:assert/strict"
import { setTimeout as sleep } from "node:timers/promises"
import { test } from "node:test"

import { Def9Error, defineLogger, memoryJobs } from "@def9/core"
import type { JobStore, LogRecord } from "@def9/core/adapters"
import { defineJob } from "@def9/core/server"
import { z } from "zod"

import { testJobStore } from "./support/job-store.ts"
import { mail, startMail, tries } from "./support/jobs.ts"

testJobStore(
  "memoryJobs",
  async () =>
    (await memoryJobs().open({
      logger: undefined as never,
      database: undefined,
    })) as JobStore
)

test("a queued job runs as the system with its input and the module's services", async () => {
  tries.length = 0
  const app = await startMail()
  const api = app.api(mail).asSystem("test")
  const { data } = await api.queue({ to: "ada" })
  assert.match(data.id, /^job_/)
  await api.queue({ to: "later", delayMs: 60_000 })

  assert.equal(await app.jobs.run(), 1)
  assert.deepEqual(tries, [
    {
      job: "deliver",
      input: { to: "ada", actor: "job:mail.deliver" },
      attempt: 1,
    },
  ])
  assert.equal(await app.jobs.run(), 0)
  assert.equal(await app.jobs.run({ now: new Date(Date.now() + 61_000) }), 1)
  await app.close()
})

test("a failing job is retried until its tries run out, then logged as failed", async () => {
  const records: LogRecord[] = []
  const attempts: number[] = []
  const flaky = defineJob(mail, {
    attempts: 3,
    backoffMs: 0,
    run: async ({ attempt }) => {
      attempts.push(attempt)
      throw new Error(`try ${attempt} failed`)
    },
  })
  const recovers = defineJob(mail, {
    attempts: 3,
    backoffMs: 0,
    run: async ({ attempt }) => {
      if (attempt < 2) throw new Error("not yet")
    },
  })
  const app = await startMail({
    jobs: { flaky, recovers },
    logger: defineLogger({ write: (record) => records.push(record) }),
  })
  const api = app.api(mail).asSystem("test")
  await api.queueJob({ name: "flaky", input: {} })
  await api.queueJob({ name: "recovers", input: {} })

  assert.equal(await app.jobs.run(), 5)
  assert.deepEqual(attempts, [1, 2, 3])
  assert.equal(await app.jobs.run(), 0)
  const messages = records.map(({ level, message }) => `${level}: ${message}`)
  assert.equal(
    messages.filter((line) => line.startsWith("warn: Job mail.flaky")).length,
    2
  )
  assert.ok(
    messages.includes("error: Job mail.flaky failed for good after 3 tries")
  )
  assert.ok(
    !messages.some((line) => line.includes("mail.recovers failed for good"))
  )
  await app.close()
})

test("a job gets the ID it was queued with on every try", async () => {
  const seen: { id: string; attempt: number }[] = []
  const charge = defineJob(mail, {
    attempts: 2,
    backoffMs: 0,
    run: async ({ id, attempt }) => {
      seen.push({ id, attempt })
      if (attempt < 2) throw new Error("no answer")
    },
  })
  const app = await startMail({ jobs: { charge } })
  const api = app.api(mail).asSystem("test")
  const { data: first } = await api.queueJob({ name: "charge", input: {} })
  assert.equal(await app.jobs.run(), 2)
  assert.deepEqual(seen, [
    { id: first.id, attempt: 1 },
    { id: first.id, attempt: 2 },
  ])

  const { data: second } = await api.queueJob({ name: "charge", input: {} })
  assert.notEqual(second.id, first.id)
  await app.jobs.run()
  assert.equal(seen.at(-1)?.id, second.id)
  await app.close()
})

test("retries wait longer each time", async () => {
  const slow = defineJob(mail, {
    attempts: 3,
    backoffMs: 1_000,
    run: async () => {
      throw new Error("down")
    },
  })
  const app = await startMail({ jobs: { slow } })
  await app.api(mail).asSystem("test").queueJob({ name: "slow", input: {} })
  const start = Date.now()
  const at = (ms: number) => new Date(start + ms)
  assert.equal(await app.jobs.run({ now: at(0) }), 1)
  assert.equal(await app.jobs.run({ now: at(500) }), 0)
  assert.equal(await app.jobs.run({ now: at(1_500) }), 1)
  // The second retry waits 2 s after the second failure.
  assert.equal(await app.jobs.run({ now: at(2_500) }), 0)
  assert.equal(await app.jobs.run({ now: at(4_500) }), 1)
  await app.close()
})

test("a try that runs too long is aborted and counts as a failure", async () => {
  let aborted: unknown
  const stuck = defineJob(mail, {
    attempts: 1,
    timeoutMs: 20,
    run: ({ signal }) =>
      new Promise<void>((resolve) => {
        signal.addEventListener("abort", () => {
          aborted = signal.reason
          resolve()
        })
      }),
  })
  const app = await startMail({ jobs: { stuck } })
  await app.api(mail).asSystem("test").queueJob({ name: "stuck", input: {} })
  assert.equal(await app.jobs.run(), 1)
  assert.match(String(aborted), /ran longer than 20 ms/)
  assert.equal(await app.jobs.run(), 0)
  await app.close()
})

test("queuing checks the input, that it survives JSON, and that the job is registered", async () => {
  const dated = defineJob(mail, {
    input: z.object({ at: z.date() }),
    run: async () => {},
  })
  const unregistered = defineJob(mail, { run: async () => {} })
  const app = await startMail({
    jobs: { dated },
    unregistered: { unregistered },
  })
  const api = app.api(mail).asSystem("test")

  const internal = (failure: unknown) =>
    failure instanceof Error && !(failure instanceof Def9Error)
  await assert.rejects(
    api.queueJob({ name: "dated", input: { at: "x" } }),
    internal
  )
  await assert.rejects(
    api.queueJob({ name: "dated", input: { at: new Date() } }),
    /doesn't survive JSON/
  )
  await assert.rejects(
    api.queueJob({ name: "unregistered", input: {} }),
    /isn't registered\. Add it to defineHandlers\(mail, handlers, \{ jobs \}\)/
  )
  await app.close()
})

test("the worker runs queued jobs without being asked, and close waits for them", async () => {
  tries.length = 0
  const app = await startMail({ worker: true, pollMs: 100 })
  await app.api(mail).asSystem("test").queue({ to: "grace" })
  for (let waited = 0; !tries.length && waited < 2_000; waited += 10) {
    await sleep(10)
  }
  assert.deepEqual(
    tries.map(({ input }) => input),
    [{ to: "grace", actor: "job:mail.deliver" }]
  )
  await app.close()
})
