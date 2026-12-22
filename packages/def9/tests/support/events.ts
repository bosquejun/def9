import {
  defineConfig,
  defineContract,
  defineLogger,
  defineModule,
  event,
  memoryJobs,
  mutation,
  type Listener,
} from "@def9/core"
import type { LoggerAdapter } from "@def9/core/adapters"
import { createApp, defineHandlers, defineService } from "@def9/core/server"
import { z } from "zod"

/** Publishes `signedUp` when someone signs up, and `closed` when an account closes. */
export const accounts = defineModule({
  id: "accounts",
  contract: defineContract({
    events: {
      signedUp: event({
        description: "Someone created an account.",
        payload: z.object({ userId: z.string(), at: z.iso.datetime() }),
      }),
      closed: event({ payload: z.object({ userId: z.string() }) }),
    },
    operations: {
      signUp: mutation({
        auth: "public",
        input: z.object({ userId: z.string() }),
        output: z.object({ eventId: z.string() }),
      }),
    },
  }),
})

/** Another module that listeners call, which records who called it. */
export const welcome = defineModule({
  id: "welcome",
  contract: defineContract({
    operations: {
      greet: mutation({
        auth: "public",
        input: z.object({ userId: z.string() }),
        output: z.object({ greeted: z.boolean() }),
      }),
    },
  }),
})

export const greetings: { userId: string; actor: string }[] = []

const signUps = defineService(accounts, {
  setup: ({ events }) => ({
    signUp: (userId: string) =>
      events.emit(accounts.contract.events.signedUp, {
        userId,
        at: new Date().toISOString(),
      }),
  }),
})

export const accountHandlers = defineHandlers(accounts, {
  signUp: async ({ input, use }) => {
    const { id } = await use(signUps).signUp(input.userId)
    return { eventId: id }
  },
})

export const welcomeHandlers = defineHandlers(welcome, {
  greet: ({ input, actor }) => {
    greetings.push({
      userId: input.userId,
      actor: actor?.kind === "system" ? actor.reason : "nobody",
    })
    return { greeted: true }
  },
})

export const quiet: LoggerAdapter = defineLogger({ write() {} })

export async function startAccounts(
  listeners: readonly Listener[],
  logger: LoggerAdapter = quiet
) {
  const app = createApp(
    defineConfig({
      logger,
      jobs: { store: memoryJobs(), worker: false },
      modules: [accounts, welcome],
      listeners,
    }),
    accountHandlers,
    welcomeHandlers
  )
  await app.start()
  return app
}
