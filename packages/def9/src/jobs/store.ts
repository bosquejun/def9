import type { MigrationProvider } from "kysely/migration"
import { z } from "zod"

import { envDefinitionSchema } from "../app/env.ts"
import type { Logger } from "../app/logger.ts"
import type { DatabaseConnection } from "../app/providers.ts"

type Awaitable<Value> = Value | Promise<Value>

function callback<Callback>() {
  return z.custom<Callback>((value) => typeof value === "function")
}

/** A queued job as a store keeps it. */
export type StoredJob = {
  id: string
  /** The job's full name, such as `feedback.sendDigest`. */
  name: string
  /** JSON input, checked by the job's schema when it runs. */
  input: unknown
  /** When it may run, in milliseconds since the epoch. */
  runAt: number
  maxAttempts: number
  /** Tries started so far, including the one a claim starts. */
  attempts: number
}

export const jobStoreSchema = z
  .looseObject({
    enqueue: callback<
      (job: Omit<StoredJob, "attempts">) => Awaitable<void>
    >().describe("Stores a new job with no tries yet."),
    claim: callback<
      (options: {
        now: number
        limit: number
        leaseMs: number
        names: readonly string[]
      }) => Awaitable<readonly StoredJob[]>
    >().describe(
      "In one atomic step, takes up to limit jobs with one of the names that are due at now, or whose lease ended by now, oldest runAt first. Adds one to each one's attempts and leases it until now + leaseMs, so no other claim takes it meanwhile."
    ),
    complete: callback<
      (id: string, attempt: number) => Awaitable<void>
    >().describe(
      "Removes a job that finished, unless another claim has taken it since: its attempts must still equal attempt."
    ),
    retry: callback<
      (
        id: string,
        attempt: number,
        options: { runAt: number; error: string }
      ) => Awaitable<void>
    >().describe(
      "Puts a job that failed back in the queue at runAt, if its attempts still equal attempt."
    ),
    fail: callback<
      (
        id: string,
        attempt: number,
        options: { error: string }
      ) => Awaitable<void>
    >().describe(
      "Marks a job failed for good, keeping it with its error, if its attempts still equal attempt. It is never claimed again."
    ),
    claimSchedule: callback<
      (name: string, slot: number) => Awaitable<boolean>
    >().describe(
      "Records that a scheduled job's slot has run, in one atomic step. Returns true only to the first caller for a slot later than any recorded for the name."
    ),
    close: callback<() => Awaitable<void>>()
      .optional()
      .describe("Releases the store's resources when the app closes."),
  })
  .describe("Keeps queued jobs and the slots of scheduled ones.")
export type JobStore = z.infer<typeof jobStoreSchema>

export type JobStoreContext = {
  logger: Logger
  /** The app's database connection, when it has one. */
  database: DatabaseConnection | undefined
}

export const jobProviderSchema = z
  .strictObject({
    open: callback<
      (context: JobStoreContext) => Awaitable<JobStore>
    >().describe("Opens the store at app startup, after migrations."),
    migrations: z
      .custom<MigrationProvider>(
        (value) =>
          typeof value === "object" &&
          value !== null &&
          "getMigrations" in value &&
          typeof value.getMigrations === "function"
      )
      .optional()
      .describe(
        "The store's own tables, applied to the app's database in a ledger of their own before module migrations."
      ),
    env: envDefinitionSchema.optional(),
  })
  .describe("Adapter that provides a store for background jobs.")
export type JobProvider = z.infer<typeof jobProviderSchema>

type MemoryJob = StoredJob & {
  status: "queued" | "running" | "failed"
  leaseUntil: number
  error?: string
}

/**
 * Keeps jobs in this process. Queued jobs are lost when it stops, and other
 * instances can't see them, so use a database store in production.
 */
export function memoryJobs(): JobProvider {
  return {
    open() {
      const jobs = new Map<string, MemoryJob>()
      const slots = new Map<string, number>()
      const current = (id: string, attempt: number) => {
        const job = jobs.get(id)
        return job?.attempts === attempt ? job : undefined
      }
      return {
        enqueue(job) {
          jobs.set(job.id, {
            ...structuredClone(job),
            attempts: 0,
            status: "queued",
            leaseUntil: 0,
          })
        },
        claim({ now, limit, leaseMs, names }) {
          const due = [...jobs.values()]
            .filter(
              (job) =>
                names.includes(job.name) &&
                ((job.status === "queued" && job.runAt <= now) ||
                  (job.status === "running" && job.leaseUntil <= now))
            )
            .sort((a, b) => a.runAt - b.runAt)
            .slice(0, limit)
          return due.map((job) => {
            job.status = "running"
            job.attempts += 1
            job.leaseUntil = now + leaseMs
            const { id, name, input, runAt, maxAttempts, attempts } = job
            return structuredClone({
              id,
              name,
              input,
              runAt,
              maxAttempts,
              attempts,
            })
          })
        },
        complete(id, attempt) {
          if (current(id, attempt)) jobs.delete(id)
        },
        retry(id, attempt, { runAt, error }) {
          const job = current(id, attempt)
          if (!job) return
          Object.assign(job, { status: "queued", runAt, error, leaseUntil: 0 })
        },
        fail(id, attempt, { error }) {
          const job = current(id, attempt)
          if (job) Object.assign(job, { status: "failed", error })
        },
        claimSchedule(name, slot) {
          if ((slots.get(name) ?? -Infinity) >= slot) return false
          slots.set(name, slot)
          return true
        },
      }
    },
  }
}
