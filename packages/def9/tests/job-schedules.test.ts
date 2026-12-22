import assert from "node:assert/strict"
import { test } from "node:test"

import { defineModule } from "@def9/core"
import {
  createModuleRunner,
  defineHandlers,
  defineJob,
} from "@def9/core/server"
import { z, ZodError } from "zod"

import { mail, sharedMemoryJobs, startMail } from "./support/jobs.ts"

const utc = (text: string) => new Date(`${text}Z`)

/**
 * The first check after startup jumps from today to the test's time, so it
 * may catch a slot from the day before. Tests start counting after it.
 */
async function warmUp(
  app: { jobs: { run(options: { now: Date }): Promise<number> } },
  now: Date
) {
  await app.jobs.run({ now })
}

function scheduled(schedule: string, runs: string[]) {
  return defineJob(mail, {
    schedule,
    run: async () => {
      runs.push(schedule)
    },
  })
}

test("a scheduled job runs once for each slot that comes while the app runs", async () => {
  const runs: string[] = []
  const nightly = scheduled("0 2 * * *", runs)
  const app = await startMail({ jobs: { nightly } })
  await warmUp(app, utc("2030-01-01T01:00:00"))
  runs.length = 0

  assert.equal(await app.jobs.run({ now: utc("2030-01-01T01:59:59") }), 0)
  assert.equal(await app.jobs.run({ now: utc("2030-01-01T02:00:30") }), 1)
  assert.equal(await app.jobs.run({ now: utc("2030-01-01T02:00:59") }), 0)
  // A check that comes late still runs the slot it missed, once.
  assert.equal(await app.jobs.run({ now: utc("2030-01-02T02:05:00") }), 1)
  assert.equal(await app.jobs.run({ now: utc("2030-01-02T03:00:00") }), 0)
  assert.equal(runs.length, 2)
  await app.close()
})

test("two instances on one store run each slot once", async () => {
  const runs: string[] = []
  const quarterly = scheduled("*/15 * * * *", runs)
  const store = await sharedMemoryJobs()
  const first = await startMail({ jobs: { quarterly }, store })
  const second = await startMail({ jobs: { quarterly }, store })

  const at = utc("2030-01-01T10:45:10")
  const counts = await Promise.all([
    first.jobs.run({ now: at }),
    second.jobs.run({ now: at }),
  ])
  assert.equal(counts[0] + counts[1], 1)
  assert.deepEqual(runs, ["*/15 * * * *"])
  await first.close()
  await second.close()
})

test("schedules follow cron's fields, ranges, lists, steps and day rules", async () => {
  const cases: [string, string, boolean][] = [
    ["30 9 * * 1-5", "2030-01-07T09:30", true], // a Monday
    ["30 9 * * 1-5", "2030-01-05T09:30", false], // a Saturday
    ["0 0 1,15 * *", "2030-03-15T00:00", true],
    ["0 0 1,15 * *", "2030-03-16T00:00", false],
    ["0 12 * 6 *", "2030-06-20T12:00", true],
    ["0 12 * 6 *", "2030-07-20T12:00", false],
    ["0 0 * * 7", "2030-01-06T00:00", true], // Sunday as 7
    // Both day fields restricted: either one matching is enough.
    ["0 0 13 * 5", "2030-09-13T00:00", true],
    ["0 0 13 * 5", "2030-09-06T00:00", true],
    ["0 0 13 * 5", "2030-09-07T00:00", false],
    ["5-10/5 * * * *", "2030-01-01T00:10", true],
    ["5-10/5 * * * *", "2030-01-01T00:07", false],
  ]
  for (const [schedule, minute, fires] of cases) {
    const runs: string[] = []
    const job = scheduled(schedule, runs)
    const app = await startMail({ jobs: { job } })
    const at = utc(`${minute}:00`)
    await warmUp(app, new Date(at.getTime() - 60_000 + 1))
    runs.length = 0
    await app.jobs.run({ now: at })
    assert.equal(runs.length, fires ? 1 : 0, `${schedule} at ${minute}`)
    await app.close()
  }
})

test("defineJob refuses bad schedules, inputs a schedule can't satisfy, and bad limits", () => {
  for (const [schedule, message] of [
    ["0 2 * *", /Expected five fields/],
    ["61 * * * *", /Invalid minute .{1,2}61.{1,2}: use values from 0 to 59/],
    ["* * 0 * *", /Invalid day of month .{1,2}0/],
    ["* * * * mon", /Invalid day of week .{1,2}mon/],
    ["*/0 * * * *", /Invalid minute/],
  ] as const) {
    assert.throws(
      () => defineJob(mail, { schedule, run: async () => {} }),
      (error: unknown) =>
        error instanceof ZodError && message.test(error.message)
    )
  }
  assert.throws(
    () =>
      defineJob(mail, {
        schedule: "* * * * *",
        input: z.object({ to: z.string() }),
        run: async () => {},
      }),
    /which its input must accept/
  )
  assert.throws(
    () => defineJob(mail, { attempts: 0, run: async () => {} }),
    ZodError
  )
  assert.throws(
    // @ts-expect-error A job needs a run function.
    () => defineJob(mail, {}),
    ZodError
  )
})

test("defineHandlers takes jobs of its own module under camelCase names", () => {
  const job = defineJob(mail, { run: async () => {} })
  const handlers = {
    queue: () => ({ id: "x" }),
    queueJob: () => ({ id: "x" }),
    whoami: () => ({ actor: "x" }),
  }
  assert.throws(
    () => defineHandlers(mail, handlers, { jobs: { "send-mail": job } }),
    /Name jobs in camelCase/
  )
  const other = defineModule({ ...mail, id: "other" })
  const foreign = defineJob(other, { run: async () => {} })
  assert.throws(
    // @ts-expect-error A module registers only its own jobs.
    () => defineHandlers(mail, handlers, { jobs: { foreign } }),
    /Expected a job from defineJob\(mail, \.\.\.\)/
  )
  assert.throws(
    () =>
      createModuleRunner(
        mail,
        defineHandlers(mail, handlers, { jobs: { a: job } }),
        defineHandlers(mail, {}, { jobs: { b: job } })
      ),
    /registered more than once/
  )
})
