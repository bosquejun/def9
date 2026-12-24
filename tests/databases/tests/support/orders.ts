import { appendFileSync, existsSync, readFileSync } from "node:fs"
import { join } from "node:path"

import {
  defineConfig,
  defineContract,
  defineEntity,
  defineLogger,
  defineModule,
  definePermissions,
  error,
  gap,
  mutation,
  type AppConfig,
} from "@def9/core"
import { addEntityColumns, type Migration } from "@def9/core/migrations"
import {
  createApp,
  defineAuthProvider,
  defineHandlers,
  defineModel,
  defineService,
  defineTenantProvider,
} from "@def9/core/server"
import { testDatabase } from "@def9/test-support"
import { z } from "zod"

const Order = defineEntity({ schema: { item: z.string() }, idPrefix: "ord" })
const permissions = definePermissions({
  buy: { description: "Place orders" },
})
const input = z.object({ item: z.string().min(1), note: z.string().optional() })

export const orders = defineModule({
  id: "orders",
  contract: defineContract({
    tenant: "optional",
    entity: Order,
    permissions,
    errors: {
      SOLD_OUT: error({
        kind: "conflict",
        message: "Sold out",
        details: z.object({ item: z.string() }),
      }),
    },
    gaps: {
      ship: gap({
        description: "Sends the item once the order is stored.",
        input: z.object({ item: z.string() }),
        output: z.object({}),
      }),
    },
    operations: {
      place: mutation({
        idempotent: true,
        auth: permissions.buy,
        input,
        output: Order,
        errors: ["SOLD_OUT"],
      }),
      reorder: mutation({ idempotent: true, input, output: Order }),
      preview: mutation({ input, output: Order }),
      signIn: mutation({
        idempotent: true,
        input: z.object({}),
        output: z.object({}),
      }),
    },
  }),
  migrations: async () => ({
    default: {
      "0001_init": {
        async up(db) {
          await db.schema
            .createTable("orders")
            .$call(addEntityColumns)
            .addColumn("item", "text", (column) => column.notNull())
            .execute()
        },
      } satisfies Migration,
    },
  }),
})
const model = defineModel(orders)

/** Where a request can stop: around its transaction, or inside it. */
export type Moment = "before" | "during" | "after"

/** Signs in whoever the authorization header names. Only buyers may place orders. */
export const buyers = new Set(["alice", "bob"])
const people = defineModule({
  id: "people",
  contract: defineContract({ operations: {} }),
  authProvider: async (): Promise<{ default: unknown }> => ({
    default: defineAuthProvider(people, () => ({
      resolve: ({ authorization }) =>
        authorization ? { id: authorization } : null,
      hasPermission: ({ id }) => buyers.has(id),
    })),
  }),
})
const teams = defineModule({
  id: "teams",
  contract: defineContract({ operations: {} }),
  tenantProvider: async (): Promise<{ default: unknown }> => ({
    default: defineTenantProvider(teams, () => ({
      resolve: ({ tenant }) => ({ id: tenant, roles: [] }),
    })),
  }),
})

/**
 * An app on the database of a folder. `at` runs at each moment of the handler
 * that places an order, so a test can hold it, break it or stop the app there.
 * The extensions are installed next to its modules.
 */
export async function startOrders(
  directory: string,
  at: (moment: Moment, item: string) => unknown = () => {},
  {
    extensions = [],
    ...settings
  }: Pick<AppConfig, "bindings" | "idempotency"> & {
    extensions?: AppConfig["modules"]
  } = {}
) {
  const log = join(directory, "runs.log")
  const service = defineService(orders, {
    setup: ({ model: access, transaction, use }) => ({
      ship: use(orders.contract.gaps.ship),
      place: (item: string) =>
        transaction(async () => {
          const order = await access(model).create({ item })
          await at("during", item)
          return order
        }),
    }),
  })
  const app = createApp(
    defineConfig({
      database: testDatabase({ directory }),
      logger: defineLogger({ write() {} }),
      ...settings,
      modules: [people(), teams(), orders(), ...extensions],
    }),
    defineHandlers(
      orders,
      {
        async place({ use, input, error }) {
          // Outside the database, so it also counts runs that saved nothing.
          appendFileSync(log, `${input.item}\n`)
          await at("before", input.item)
          if (input.item === "sold out") throw error("SOLD_OUT", { item: "x" })
          const order = await use(service).place(input.item)
          await use(service).ship({ item: input.item })
          await at("after", input.item)
          return order
        },
        reorder: ({ use, input }) => use(service).place(input.item),
        preview: ({ use, input }) => use(service).place(input.item),
        signIn({ session }) {
          session.set("token", { expiresAt: new Date().toISOString() })
          return {}
        },
      },
      { gaps: { ship: async () => ({}) } }
    )
  )
  await app.start()
  const runner = app.modules.find(({ id }) => id === "orders")
  if (!runner) throw new Error("Expected the orders module")

  return {
    app,
    /** Places an order over a transport, as `alice` unless told otherwise. */
    send: (
      key: string | undefined,
      input: object = { item: "book" },
      {
        operation = "place",
        who = "alice",
        tenant,
      }: { operation?: string; who?: string; tenant?: string } = {}
    ) =>
      runner.invoke(
        operation,
        input,
        { credentials: { authorization: who, tenant } },
        { idempotencyKey: key }
      ),
    /** The items whose handler ran, in order. */
    runs: () =>
      existsSync(log) ? readFileSync(log, "utf8").trim().split("\n") : [],
  }
}
