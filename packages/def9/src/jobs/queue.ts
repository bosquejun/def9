import { z } from "zod"

import type { Logger } from "../app/logger.ts"
import type { DatabaseConnection } from "../app/providers.ts"
import { createId } from "../data/id.ts"
import { afterCommit } from "../data/transaction.ts"
import { latestSlot, parseSchedule, type Schedule } from "./cron.ts"
import { retryDelay, type JobDefinition } from "./definition.ts"
import {
  jobStoreSchema,
  type JobProvider,
  type JobStore,
  type StoredJob,
} from "./store.ts"

/** A job a module registered, with the runner that runs it as the system. */
export type RegisteredJob = Readonly<{
  /** The full name, such as `feedback.sendDigest`. */
  name: string
  definition: JobDefinition
  run(
    input: unknown,
    meta: { id: string; attempt: number; signal: AbortSignal }
  ): Promise<void>
}>

export const enqueueOptionsSchema = z
  .strictObject({
    delayMs: z
      .int()
      .min(0)
      .optional()
      .describe("Wait this long before the job may run."),
    runAt: z
      .date()
      .optional()
      .describe("Run the job at this time, or soon after."),
  })
  .refine(
    ({ delayMs, runAt }) => delayMs === undefined || runAt === undefined,
    "Give delayMs or runAt, not both"
  )
  .describe("When a queued job may run.")
export type EnqueueOptions = z.input<typeof enqueueOptionsSchema>

/** Time a slow app gets to finish the jobs it is running when it stops. */
const stopGraceMs = 10_000
/** Time after a try's own limit before another instance may take its job. */
const leaseMarginMs = 30_000

function errorText(error: unknown) {
  return error instanceof Error ? (error.stack ?? error.message) : String(error)
}

export function createJobQueue(options: {
  provider: JobProvider
  logger: Logger
  getDatabase: () => DatabaseConnection | undefined
  worker: boolean
  concurrency: number
  pollMs: number
  now?: () => number
}) {
  const { logger, concurrency, pollMs } = options
  const now = options.now ?? Date.now
  const byName = new Map<string, RegisteredJob>()
  const byDefinition = new Map<JobDefinition, RegisteredJob>()
  const schedules: { job: RegisteredJob; schedule: Schedule }[] = []
  const active = new Set<Promise<void>>()
  const controllers = new Set<AbortController>()
  let store: JobStore | undefined
  let lastCheck = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  let ticking: Promise<void> | undefined
  let stopped = false

  function register(jobs: readonly RegisteredJob[]) {
    for (const job of jobs) {
      byName.set(job.name, job)
      byDefinition.set(job.definition, job)
      if (job.definition.schedule) {
        schedules.push({
          job,
          schedule: parseSchedule(job.definition.schedule),
        })
      }
    }
  }

  function openStore() {
    if (!store) throw new Error("Start the app before queuing or running jobs")
    return store
  }

  const leaseMs = () =>
    Math.max(
      0,
      ...[...byName.values()].map(({ definition }) => definition.timeoutMs)
    ) + leaseMarginMs

  async function settle(
    stored: StoredJob,
    job: RegisteredJob,
    error: unknown,
    clock: () => number
  ) {
    const store = openStore()
    const text = errorText(error)
    const jobLogger = logger.child({
      job: stored.name,
      jobId: stored.id,
      attempt: stored.attempts,
    })
    if (stored.attempts < stored.maxAttempts) {
      const runAt = clock() + retryDelay(job.definition, stored.attempts)
      jobLogger.warn(`Job ${stored.name} failed and will be retried`, {
        err: error,
      })
      await store.retry(stored.id, stored.attempts, { runAt, error: text })
      return
    }
    jobLogger.error(
      `Job ${stored.name} failed for good after ${stored.attempts} tries`,
      {
        err: error,
      }
    )
    await store.fail(stored.id, stored.attempts, { error: text })
  }

  /** Runs one claimed try to the end, and records how it went. */
  async function execute(stored: StoredJob, clock: () => number) {
    const store = openStore()
    const job = byName.get(stored.name)
    if (!job) return
    if (stored.attempts > stored.maxAttempts) {
      // Its tries ran out while instances stopped in the middle of it.
      await store.fail(stored.id, stored.attempts, {
        error:
          "Ran out of tries: the instances running it stopped before it finished",
      })
      return
    }
    const parsed = await job.definition.input.safeParseAsync(stored.input)
    if (!parsed.success) {
      logger.error(`Job ${stored.name} has input its schema refuses`, {
        jobId: stored.id,
        err: parsed.error,
      })
      await store.fail(stored.id, stored.attempts, {
        error: errorText(parsed.error),
      })
      return
    }
    const controller = new AbortController()
    controllers.add(controller)
    let timeout: ReturnType<typeof setTimeout> | undefined
    const expired = new Promise<never>((_, reject) => {
      timeout = setTimeout(() => {
        const error = new Error(
          `Job ${stored.name} ran longer than ${job.definition.timeoutMs} ms`
        )
        controller.abort(error)
        reject(error)
      }, job.definition.timeoutMs)
    })
    try {
      await Promise.race([
        job.run(parsed.data, {
          id: stored.id,
          attempt: stored.attempts,
          signal: controller.signal,
        }),
        expired,
      ])
      await store.complete(stored.id, stored.attempts)
    } catch (error) {
      await settle(stored, job, error, clock)
    } finally {
      clearTimeout(timeout)
      controllers.delete(controller)
    }
  }

  function track(stored: StoredJob, clock: () => number = now) {
    const running: Promise<void> = execute(stored, clock)
      .catch((error: unknown) => {
        logger.error(`Could not record how job ${stored.name} went`, {
          err: error,
        })
      })
      .finally(() => active.delete(running))
    active.add(running)
    return running
  }

  /** Queues the runs of scheduled jobs whose slot came since the last check. */
  async function fireSchedules(at: number) {
    const store = openStore()
    const after = lastCheck
    lastCheck = Math.max(lastCheck, at)
    for (const { job, schedule } of schedules) {
      const slot = latestSlot(schedule, after, at)
      if (slot === undefined) continue
      if (!(await store.claimSchedule(job.name, slot))) continue
      await store.enqueue({
        id: createId("job"),
        name: job.name,
        input: {},
        runAt: slot,
        maxAttempts: job.definition.attempts,
      })
    }
  }

  async function claim(at: number, limit: number) {
    if (limit <= 0 || !byName.size) return []
    return openStore().claim({
      now: at,
      limit,
      leaseMs: leaseMs(),
      names: [...byName.keys()],
    })
  }

  async function tick() {
    try {
      const at = now()
      await fireSchedules(at)
      for (const stored of await claim(at, concurrency - active.size)) {
        void track(stored)
      }
    } catch (error) {
      logger.error("Could not check for due jobs", { err: error })
    }
  }

  function schedule(delayMs: number) {
    if (stopped || !options.worker) return
    clearTimeout(timer)
    timer = setTimeout(() => {
      ticking ??= tick().finally(() => {
        ticking = undefined
        schedule(pollMs)
      })
    }, delayMs)
    timer.unref?.()
  }

  return {
    register,
    /** The names of the registered jobs. */
    get names() {
      return [...byName.keys()]
    },
    async start() {
      store = jobStoreSchema.parse(
        await options.provider.open({ logger, database: options.getDatabase() })
      ) as JobStore
      lastCheck = now()
      if (byName.size) schedule(0)
    },
    /**
     * Queues a registered job. Inside a transaction, it is stored once the
     * transaction commits, and never if it rolls back.
     */
    async enqueue(
      definition: JobDefinition,
      input: unknown,
      enqueue?: EnqueueOptions
    ) {
      const job = byDefinition.get(definition)
      if (!job) {
        throw new Error(
          `This job of module ${definition.module.id} isn't registered. Add it to defineHandlers(${definition.module.id}, handlers, { jobs }).`
        )
      }
      const { delayMs, runAt } = enqueueOptionsSchema.parse(enqueue ?? {})
      await job.definition.input.parseAsync(input)
      const json: unknown = JSON.parse(JSON.stringify(input ?? null))
      if (!(await job.definition.input.safeParseAsync(json)).success) {
        throw new Error(
          `The input of job ${job.name} doesn't survive JSON. Queue plain values, such as ISO strings instead of dates.`
        )
      }
      const stored = {
        id: createId("job"),
        name: job.name,
        input: json,
        runAt: runAt?.getTime() ?? now() + (delayMs ?? 0),
        maxAttempts: job.definition.attempts,
      }
      const store = openStore()
      await afterCommit(async () => {
        await store.enqueue(stored)
        if (stored.runAt <= now()) schedule(0)
      })
      return { id: stored.id }
    },
    /**
     * Stores a run of a registered job by name, now, with JSON input the
     * caller has checked. Callers that follow a transaction wrap it in
     * afterCommit() themselves.
     */
    async store(name: string, input: unknown) {
      const job = byName.get(name)
      if (!job) throw new Error(`No job named ${name} is registered`)
      const stored = {
        id: createId("job"),
        name,
        input,
        runAt: now(),
        maxAttempts: job.definition.attempts,
      }
      await openStore().enqueue(stored)
      schedule(0)
      return { id: stored.id }
    },
    /**
     * Runs every job that is due, and those that become due while it runs,
     * then resolves with how many tries it made. For tests, scripts and
     * hosts without a long-running worker.
     */
    async run(runOptions: { now?: Date } = {}) {
      const at = runOptions.now?.getTime() ?? now()
      await fireSchedules(at)
      let tries = 0
      for (;;) {
        const claimed = await claim(at, concurrency)
        if (!claimed.length) return tries
        tries += claimed.length
        await Promise.all(claimed.map((stored) => track(stored, () => at)))
      }
    },
    async close() {
      stopped = true
      clearTimeout(timer)
      await ticking
      let grace: ReturnType<typeof setTimeout> | undefined
      await Promise.race([
        Promise.allSettled([...active]),
        new Promise((resolve) => {
          grace = setTimeout(resolve, stopGraceMs)
        }),
      ])
      clearTimeout(grace)
      for (const controller of controllers) {
        controller.abort(new Error("The app is stopping"))
      }
      await store?.close?.()
    },
  }
}

export type JobQueue = ReturnType<typeof createJobQueue>
