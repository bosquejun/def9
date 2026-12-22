import {
  defineConfig,
  defineContract,
  defineLogger,
  defineModule,
  memoryJobs,
  mutation,
  query,
} from "@def9/core"
import type { JobProvider, LoggerAdapter } from "@def9/core/adapters"
import {
  createApp,
  defineHandlers,
  defineJob,
  defineService,
  type JobDefinition,
} from "@def9/core/server"
import { z } from "zod"

/** A module whose `queue` operation queues `deliver` through a service. */
export const mail = defineModule({
  id: "mail",
  contract: defineContract({
    operations: {
      queue: mutation({
        auth: "public",
        input: z.object({
          to: z.string(),
          delayMs: z.int().optional(),
        }),
        output: z.object({ id: z.string() }),
      }),
      queueJob: mutation({
        auth: "public",
        input: z.object({ name: z.string(), input: z.unknown() }),
        output: z.object({ id: z.string() }),
      }),
      whoami: query({
        auth: "public",
        input: z.object({}),
        output: z.object({ actor: z.string() }),
      }),
    },
  }),
})

/** Records each try of the jobs below, for tests to check. */
export const tries: { job: string; input: unknown; attempt: number }[] = []

export const deliver = defineJob(mail, {
  input: z.object({ to: z.string() }),
  run: async ({ input, attempt, api, use }) => {
    const { data } = await api(mail).whoami({})
    tries.push({
      job: "deliver",
      input: { ...input, actor: data.actor },
      attempt,
    })
    use(outbox)
  },
})

/** The extra jobs of the app startMail() last started, by name. */
const registry = new Map<string, JobDefinition<typeof mail, z.ZodType>>()

export const outbox = defineService(mail, {
  setup: ({ jobs }) => ({
    queue: (to: string, delayMs?: number) =>
      jobs.enqueue(deliver, { to }, { delayMs }),
    queueJob(name: string, input: unknown) {
      const job = registry.get(name)
      if (!job) throw new Error(`No job ${name}`)
      return jobs.enqueue(job, input)
    },
  }),
})

export const quiet: LoggerAdapter = defineLogger({ write() {} })

/** Starts the mail module with extra jobs, on a store that tests may share. */
export async function startMail(
  options: {
    jobs?: Record<string, JobDefinition<typeof mail, z.ZodType>>
    store?: JobProvider
    worker?: boolean
    pollMs?: number
    logger?: LoggerAdapter
    /** Jobs the service may try to queue that the app doesn't register. */
    unregistered?: Record<string, JobDefinition<typeof mail, z.ZodType>>
  } = {}
) {
  registry.clear()
  for (const [name, job] of Object.entries({
    ...options.jobs,
    ...options.unregistered,
  })) {
    registry.set(name, job)
  }
  const app = createApp(
    defineConfig({
      logger: options.logger ?? quiet,
      jobs: {
        store: options.store ?? memoryJobs(),
        worker: options.worker ?? false,
        pollMs: options.pollMs,
      },
      modules: [mail],
    }),
    defineHandlers(
      mail,
      {
        queue: ({ input, use }) => use(outbox).queue(input.to, input.delayMs),
        queueJob: ({ input, use }) =>
          use(outbox).queueJob(input.name, input.input),
        whoami: ({ actor }) => ({
          actor: actor?.kind === "system" ? actor.reason : "nobody",
        }),
      },
      { jobs: { deliver, ...options.jobs } }
    )
  )
  await app.start()
  return app
}

/** A provider whose every open returns the same memory store, as two instances sharing a database would. */
export async function sharedMemoryJobs(): Promise<JobProvider> {
  const store = await memoryJobs().open({
    logger: undefined as never,
    database: undefined,
  })
  return { open: () => store }
}
