import assert from "node:assert/strict"
import { test, type TestContext } from "node:test"

import {
  defineConfig,
  defineContract,
  defineEntity,
  defineModule,
  mutation,
  successOutput,
} from "@def9/core"
import { addEntityColumns, type Migration } from "@def9/core/migrations"
import {
  createApp,
  defineAuthProvider,
  defineCache,
  defineHandlers,
  defineModel,
  defineService,
  defineTenantProvider,
} from "@def9/core/server"
import { testDatabase } from "@def9/test-support"
import { z } from "zod"

const run = {
  auth: "authenticated",
  input: z.object({}),
  output: successOutput,
} as const

const books = defineModule({
  id: "books",
  contract: defineContract({
    entity: defineEntity({
      schema: { title: z.string() },
      idPrefix: "bok",
    }),
    operations: {
      run: mutation(run),
      runInTenant: mutation({ ...run, tenant: "required" }),
    },
  }),
  migrations: async () => ({
    default: {
      "0001_init": {
        async up(db) {
          await db.schema
            .createTable("books")
            .$call(addEntityColumns)
            .addColumn("title", "text", (column) => column.notNull())
            .execute()
        },
      } satisfies Migration,
    },
  }),
})
const booksModel = defineModel(books)

const cacheOf = (name: string, tenant?: boolean) =>
  defineCache(books, { name, value: z.number(), ttl: "1m", tenant })
const counts = cacheOf("counts")
const tenantCounts = cacheOf("tenant-counts", true)
const sharedCounts = cacheOf("shared-counts", false)

const booksService = defineService(books, {
  setup: ({ model, transaction, cache }) => {
    const rows = model(booksModel)
    return {
      cache,
      transaction,
      add: (title: string) => rows.create({ title }),
      count: () =>
        cache.remember(
          counts,
          "all",
          async () => (await rows.findMany({ select: ["id"] })).length
        ),
    }
  },
})
type Books = ReturnType<
  Extract<(typeof booksService)["setup"], (context: never) => unknown>
>

// Everyone who signs in belongs to every tenant.
const people = defineModule({
  id: "people",
  contract: defineContract({ operations: {} }),
  authProvider: async (): Promise<{ default: unknown }> => ({
    default: defineAuthProvider(people, () => ({
      resolve: ({ authorization }) =>
        authorization ? { id: authorization } : null,
      hasPermission: () => false,
    })),
  }),
})
const orgs = defineModule({
  id: "orgs",
  contract: defineContract({ operations: {} }),
  tenantProvider: async (): Promise<{ default: unknown }> => ({
    default: defineTenantProvider(orgs, () => ({
      resolve: ({ tenant }) => ({ id: tenant, roles: [] }),
    })),
  }),
})

/** Starts an app and returns a way to run code in its service, in a tenant or outside any. */
async function start(t: TestContext) {
  let task: (books: Books) => Promise<unknown>
  const handler = async ({
    use,
  }: {
    use: (service: typeof booksService) => Books
  }) => {
    await task(use(booksService))
    return { success: true as const }
  }
  const app = createApp(
    defineConfig({ database: testDatabase(), modules: [people, orgs, books] }),
    defineHandlers(books, { run: handler, runInTenant: handler })
  )
  t.after(() => app.close())
  await app.start()
  const runner = app.modules.find(({ id }) => id === "books")
  assert.ok(runner)
  return async (work: typeof task, tenant?: string) => {
    let failure: unknown
    task = (service) =>
      work(service).catch((error: unknown) => {
        failure = error
      })
    const result = await runner.invoke(
      tenant ? "runInTenant" : "run",
      {},
      {
        credentials: { authorization: "ada", tenant },
      }
    )
    if (failure) throw failure
    assert.equal(result.kind, "success")
  }
}

test("a delete in a transaction waits for the commit", async (t) => {
  const within = await start(t)
  await within(async ({ add, cache, count, transaction }) => {
    assert.equal(await count(), 0)
    await transaction(async () => {
      await add("Dune")
      await cache.delete(counts, "all")
    })
    assert.equal(await count(), 1)

    await add("Emma")
    await assert.rejects(
      transaction(async () => {
        await cache.delete(counts, "all")
        throw new Error("Changed my mind")
      }),
      /Changed my mind/
    )
    assert.equal(await count(), 1)
  })
})

test("a transaction reads its own changes and shares none of them", async (t) => {
  const within = await start(t)
  await within(async ({ add, count, transaction }) => {
    await assert.rejects(
      transaction(async () => {
        await add("Dune")
        assert.equal(await count(), 1)
        throw new Error("Changed my mind")
      }),
      /Changed my mind/
    )
    assert.equal(await count(), 0)
    await transaction(async () => {
      await add("Dune")
      assert.equal(await count(), 1)
    })
  })
})

test("each tenant has its own values unless they are shared", async (t) => {
  const within = await start(t)
  const seen: number[] = []
  const remember =
    (definition: typeof counts, value: number) =>
    async ({ cache }: Books) => {
      seen.push(await cache.remember(definition, "all", () => value))
    }
  await within(remember(tenantCounts, 1), "acme")
  await within(remember(tenantCounts, 2), "globex")
  await within(remember(tenantCounts, 3), "acme")
  assert.deepEqual(seen, [1, 2, 1])

  // Deleting one tenant's value leaves the others.
  await within(({ cache }) => cache.delete(tenantCounts, "all"), "acme")
  await within(remember(tenantCounts, 4), "acme")
  await within(remember(tenantCounts, 5), "globex")
  assert.deepEqual(seen.slice(3), [4, 2])

  await within(remember(sharedCounts, 6), "acme")
  await within(remember(sharedCounts, 7), "globex")
  await within(remember(sharedCounts, 8))
  assert.deepEqual(seen.slice(5), [6, 6, 6])
})

test("a cache can't mix tenants by accident", async (t) => {
  const within = await start(t)
  const remember =
    (definition: typeof counts) =>
    ({ cache }: Books) =>
      cache.remember(definition, "all", () => 1)
  await assert.rejects(within(remember(counts), "acme"), /Set tenant: true/)
  await assert.rejects(within(remember(tenantCounts)), /runs outside one/)
})
