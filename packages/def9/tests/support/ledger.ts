import {
  defineConfig,
  defineContract,
  defineLogger,
  defineModule,
  definePermissions,
  Def9Error,
  error,
  mutation,
  query,
  successOutput,
} from "@def9/core"
import {
  createApp,
  defineHandlers,
  defineServerModule,
  defineService,
  page,
} from "@def9/core/server"
import { z } from "zod"

const permissions = definePermissions({
  write: { description: "Write entries" },
})

/** A module whose operations cover each access level, errors, pages, and sessions. */
export const ledger = defineModule({
  id: "ledger",
  contract: defineContract({
    permissions,
    errors: {
      LOCKED: error({
        kind: "conflict",
        message: "The ledger is locked",
        details: z.object({ by: z.string() }),
      }),
    },
    operations: {
      ping: query({
        auth: "public",
        input: z.object({}),
        output: z.object({ caller: z.string().nullable() }),
      }),
      whoami: query({
        input: z.object({}),
        output: z.object({ id: z.string(), actor: z.string() }),
      }),
      add: mutation({
        auth: permissions.write,
        input: z.object({ amount: z.coerce.number().positive() }),
        output: z.object({ amount: z.number() }),
        errors: ["LOCKED"],
      }),
      entries: query({
        auth: "public",
        paginate: true,
        output: z.array(z.object({ id: z.string() })),
      }),
      open: mutation({
        auth: "public",
        input: z.object({}),
        output: successOutput,
      }),
    },
  }),
})

const ledgerHandlers = defineHandlers(ledger, {
  ping: ({ authUser }) => ({ caller: authUser?.id ?? null }),
  whoami({ authUser, actor, logger }) {
    logger.info("whoami")
    return {
      id: authUser.id,
      actor: actor.kind === "system" ? `system: ${actor.reason}` : actor.kind,
    }
  },
  add({ input, error }) {
    if (input.amount === 13) throw error("LOCKED", { by: "auditor" })
    const entry = { amount: input.amount, internal: "hidden" }
    return entry
  },
  entries: ({ input }) =>
    page([{ id: "a" }, { id: "b" }], input.pagination.limit, ({ id }) => [
      id,
      id,
    ]),
  open({ session }) {
    session.set("t".repeat(43), { expiresAt: "2099-01-01T00:00:00.000Z" })
    return { success: true as const }
  },
})

/** A module that reaches the ledger through its handlers and services. */
export const shop = defineModule({
  id: "shop",
  contract: defineContract({
    errors: {
      SALE_REFUSED: error({ kind: "forbidden", message: "Sale refused" }),
    },
    operations: {
      whoami: query({
        auth: "public",
        input: z.object({}),
        output: z.object({ id: z.string(), actor: z.string() }),
      }),
      sell: mutation({
        auth: "public",
        input: z.object({ amount: z.number() }),
        output: z.object({ amount: z.number() }),
        errors: ["SALE_REFUSED"],
      }),
      open: mutation({
        auth: "public",
        input: z.object({}),
        output: successOutput,
      }),
    },
  }),
})

const sales = defineService(shop, {
  setup: ({ api, appError }) => ({
    async sell(amount: number) {
      try {
        return (await api(ledger).add({ amount })).data
      } catch (failure) {
        if (failure instanceof Def9Error && failure.code === "FORBIDDEN") {
          throw appError("SALE_REFUSED", "You cannot sell")
        }
        throw failure
      }
    },
  }),
})

const shopHandlers = defineHandlers(shop, {
  whoami: async ({ api }) => (await api(ledger).whoami()).data,
  sell: ({ input, use }) => use(sales).sell(input.amount),
  open: async ({ api }) => (await api(ledger).open()).data,
})

export type LogEntry = { message: string; fields: Record<string, unknown> }

/** Both modules behind a provider that grants `ledger:write` to the named user IDs. */
export function createLedgerApp(writers: readonly string[] = []) {
  const logs: LogEntry[] = []
  const app = createApp(
    defineConfig({
      logger: defineLogger({
        write: ({ message, fields }) => void logs.push({ message, fields }),
      }),
      modules: [
        defineServerModule(ledger, {
          auth: {
            resolve: ({ authorization }) =>
              authorization ? { id: authorization } : null,
            hasPermission: (user, name) =>
              name === "ledger:write" && writers.includes(user.id),
          },
        }),
        shop(),
      ],
    }),
    ledgerHandlers,
    shopHandlers
  )
  return { app, logs }
}
