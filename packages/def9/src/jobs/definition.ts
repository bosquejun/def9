import { z } from "zod"

import type { Logger } from "../app/logger.ts"
import { moduleSchema, type Module } from "../contract/module.ts"
import type { UseApi } from "../server/api.ts"
import type { UseService } from "../server/services.ts"
import { scheduleSchema } from "./cron.ts"

/** What a job's `run` receives. */
export type JobContext<Definition extends Module, Input extends z.ZodType> = {
  /**
   * The ID `jobs.enqueue()` returned, the same on every try. Pass it to an
   * outside service as an idempotency key, so a retry doesn't repeat the work.
   */
  id: string
  /** The input the job was queued with, parsed by its schema. */
  input: z.output<Input>
  /** Which try this is, starting at 1. */
  attempt: number
  /** Aborts when the job runs out of time or the app stops. Pass it to slow calls. */
  signal: AbortSignal
  /** Logger scoped to this job and run. */
  logger: Logger
  /** The module's services, as in a handler. */
  use: UseService<Definition>
  /** Calls installed modules as the system, with the job's name as the reason. */
  api: UseApi
}

const jobOptionsSchema = z
  .strictObject({
    input: z
      .instanceof(z.ZodType)
      .default(() => z.object({}))
      .describe(
        "Zod schema for what the job is queued with. Values must survive JSON. Defaults to an empty object."
      ),
    schedule: scheduleSchema
      .optional()
      .describe(
        "Runs the job on this UTC cron schedule, with an empty object as input, once per slot across every instance."
      ),
    attempts: z
      .int()
      .min(1)
      .max(100)
      .default(3)
      .describe("How many times to try the job before it is marked failed."),
    backoffMs: z
      .int()
      .min(0)
      .max(3_600_000)
      .default(1_000)
      .describe(
        "Wait before the first retry. Each later retry waits twice as long, up to an hour."
      ),
    timeoutMs: z
      .int()
      .min(1)
      .max(3_600_000)
      .default(60_000)
      .describe(
        "How long one try may run before it counts as failed and its signal aborts."
      ),
    run: z
      .custom<(context: never) => Promise<void>>(
        (value) => typeof value === "function",
        "Expected an async function that does the job's work"
      )
      .describe("Does the job's work. Throw to fail this try."),
  })
  .superRefine(({ schedule, input }, context) => {
    if (schedule && !input.safeParse({}).success) {
      context.addIssue({
        code: "custom",
        path: ["input"],
        message:
          "A scheduled job runs with an empty object, which its input must accept",
      })
    }
  })
  .describe("Background work a module queues, or runs on a schedule.")

type JobOptions = z.output<typeof jobOptionsSchema>

/** A module's background job, from `defineJob()`. */
export type JobDefinition<
  Definition extends Module = Module,
  Input extends z.ZodType = z.ZodType,
> = Readonly<
  Omit<JobOptions, "input" | "run"> & {
    kind: "job"
    module: Definition
    input: Input
    run: (context: JobContext<Definition, Input>) => Promise<void>
  }
>

export function isJob(value: unknown): value is JobDefinition {
  return (
    typeof value === "object" &&
    value !== null &&
    Reflect.get(value, "kind") === "job"
  )
}

/**
 * Defines background work for a module. Register it with
 * `defineHandlers(module, handlers, { jobs: { name: job } })`, queue it from
 * a service with `jobs.enqueue(job, input)`, or give it a `schedule`.
 */
export function defineJob<
  const Definition extends Module,
  Input extends z.ZodType = z.ZodObject<{}>,
>(
  module: Definition,
  options: {
    input?: Input
    schedule?: string
    attempts?: number
    backoffMs?: number
    timeoutMs?: number
    run: (
      context: JobContext<NoInfer<Definition>, NoInfer<Input>>
    ) => Promise<void>
  }
): JobDefinition<Definition, Input> {
  moduleSchema.parse(module)
  const parsed = jobOptionsSchema.parse(options)
  return Object.freeze({ ...parsed, kind: "job", module }) as JobDefinition<
    Definition,
    Input
  >
}

/** Wait before the next try, after `attempt` tries have failed. */
export function retryDelay(job: JobDefinition, attempt: number) {
  return Math.min(job.backoffMs * 2 ** (attempt - 1), 3_600_000)
}
