import assert from "node:assert/strict"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"

import {
  defaultTenantId,
  defineConfig,
  defineContract,
  defineEntity,
  defineModule,
  definePermissions,
  mutation,
  query,
} from "@def9/core"
import {
  addEntityColumns,
  addTenantColumn,
  type Migration,
} from "@def9/core/migrations"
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

const Note = defineEntity({ schema: { body: z.string() }, idPrefix: "nte" })
const permissions = definePermissions({
  notes: { write: { description: "Write notes" } },
})
const notes = defineModule({
  id: "notes",
  contract: defineContract({
    tenant: "required",
    entity: Note,
    permissions,
    operations: {
      write: mutation({
        auth: permissions.notes.write,
        input: z.object({ body: z.string() }),
        output: Note,
      }),
      list: query({
        auth: "authenticated",
        input: z.object({}),
        output: z.object({ bodies: z.array(z.string()) }),
      }),
      edit: mutation({
        auth: "authenticated",
        input: z.object({ id: z.string(), body: z.string() }),
        output: z.object({ changed: z.boolean() }),
      }),
      tenantOf: query({
        auth: "authenticated",
        tenant: "optional",
        input: z.object({}),
        output: z.object({
          tenant: z.string().nullable(),
          implicit: z.boolean(),
        }),
      }),
    },
  }),
  migrations: async () => ({
    default: {
      "0001_init": {
        async up(db) {
          await db.schema
            .createTable("notes")
            .$call(addEntityColumns)
            .$call(addTenantColumn)
            .addColumn("body", "text", (column) => column.notNull())
            .execute()
          await db.schema
            .createIndex("notes_tenantId_index")
            .on("notes")
            .column("tenantId")
            .execute()
        },
      } satisfies Migration,
    },
  }),
})
const notesModel = defineModel(notes, { tenant: true })
const rows = defineService(notes, {
  setup: ({ model, tenant }) => ({ rows: model(notesModel), tenant }),
})
const handlers = defineHandlers(notes, {
  write: ({ use, input }) => use(rows).rows.create(input),
  list: async ({ use }) => ({
    bodies: (
      await use(rows).rows.findMany({
        select: ["body"],
        orderBy: [["body", "asc"]],
      })
    ).map(({ body }) => body),
  }),
  edit: async ({ use, input }) => ({
    changed: await use(rows).rows.update(input.id, { body: input.body }),
  }),
  tenantOf: ({ use, tenant }) => {
    const seen = use(rows).tenant
    assert.equal(seen?.id, tenant?.id)
    assert.equal(seen?.implicit, tenant?.implicit)
    return { tenant: tenant?.id ?? null, implicit: tenant?.implicit === true }
  },
})

// Signs in whoever the authorization header names, and grants notes:write
// only through the roles a tenant says they hold.
const people = defineModule({
  id: "people",
  contract: defineContract({ operations: {} }),
  authProvider: async (): Promise<{ default: unknown }> => ({
    default: defineAuthProvider(people, () => ({
      resolve: ({ authorization }) =>
        authorization ? { id: authorization } : null,
      hasPermission: (_user, name, scope) =>
        name === "notes:notes.write" &&
        scope?.roles.includes("writer") === true,
    })),
  }),
})

// alice belongs to acme as a writer and to globex as a reader; bob only to globex.
const memberships: Record<string, Record<string, string[]>> = {
  acme: { alice: ["writer"] },
  globex: { alice: ["reader"], bob: ["writer"] },
}
const orgs = defineModule({
  id: "orgs",
  contract: defineContract({ operations: {} }),
  tenantProvider: async (): Promise<{ default: unknown }> => ({
    default: defineTenantProvider(orgs, () => ({
      resolve: ({ user, tenant }) => {
        const roles = user && memberships[tenant]?.[user.id]
        return roles ? { id: tenant, roles } : null
      },
    })),
  }),
})

async function withApp(
  modules: readonly unknown[],
  run: (
    call: (
      name: string,
      input: object,
      who?: string,
      tenant?: string
    ) => ReturnType<ReturnType<typeof createApp>["modules"][number]["invoke"]>
  ) => Promise<void>
) {
  const directory = mkdtempSync(join(tmpdir(), "def9-tenancy-"))
  const app = createApp(
    defineConfig({
      database: testDatabase({ directory }),
      modules: modules as never,
    }),
    handlers as never
  )
  try {
    await app.start()
    const runner = app.modules.find(({ id }) => id === "notes")
    assert.ok(runner)
    await run((name, input, who, tenant) =>
      runner.invoke(name, input, {
        credentials: { authorization: who, tenant },
      })
    )
  } finally {
    await app.close()
    rmSync(directory, { recursive: true, force: true })
  }
}

test("a tenant provider keeps each tenant's rows and permissions apart", async () => {
  await withApp([people, orgs, notes], async (call) => {
    // A tenant operation needs a tenant the caller belongs to.
    assert.equal((await call("list", {}, "alice")).kind, "tenant_required")
    assert.equal(
      (await call("list", {}, "bob", "acme")).kind,
      "tenant_not_found"
    )
    assert.equal(
      (await call("list", {}, "alice", "nowhere")).kind,
      "tenant_not_found"
    )
    assert.equal(
      (await call("list", {}, "alice", "no/such id")).kind,
      "tenant_not_found"
    )
    // Unauthenticated callers learn nothing about tenants.
    assert.equal(
      (await call("list", {}, undefined, "acme")).kind,
      "unauthenticated"
    )

    // A role held in one tenant grants nothing in another.
    const written = await call("write", { body: "acme plan" }, "alice", "acme")
    assert.equal(written.kind, "success")
    assert.equal(
      (await call("write", { body: "leak" }, "alice", "globex")).kind,
      "forbidden"
    )
    assert.equal(
      (await call("write", { body: "globex plan" }, "bob", "globex")).kind,
      "success"
    )

    const list = async (who: string, tenant: string) => {
      const result = await call("list", {}, who, tenant)
      assert.ok(result.kind === "success")
      return (result.data as { bodies: string[] }).bodies
    }
    assert.deepEqual(await list("alice", "acme"), ["acme plan"])
    assert.deepEqual(await list("alice", "globex"), ["globex plan"])

    // A row from another tenant can't be changed, even by its ID.
    assert.ok(written.kind === "success")
    const { id } = written.data as { id: string }
    const edited = await call("edit", { id, body: "x" }, "bob", "globex")
    assert.ok(edited.kind === "success")
    assert.deepEqual(edited.data, { changed: false })
    assert.deepEqual(await list("alice", "acme"), ["acme plan"])

    // An optional tenant is used when named and left out otherwise.
    const named = await call("tenantOf", {}, "alice", "acme")
    assert.ok(named.kind === "success")
    assert.deepEqual(named.data, { tenant: "acme", implicit: false })
    const none = await call("tenantOf", {}, "alice")
    assert.ok(none.kind === "success")
    assert.deepEqual(none.data, { tenant: null, implicit: false })
  })
})

test("without a tenant provider every row lands in the default tenant", async () => {
  const everyone = defineModule({
    id: "people",
    contract: defineContract({ operations: {} }),
    authProvider: async (): Promise<{ default: unknown }> => ({
      default: defineAuthProvider(everyone, () => ({
        resolve: ({ authorization }) =>
          authorization ? { id: authorization } : null,
        // Single-tenant apps check permissions app-wide, with no scope.
        hasPermission: (_user, _name, scope) => scope === undefined,
      })),
    }),
  })
  await withApp([everyone, notes], async (call) => {
    // The header means nothing to a single-tenant app.
    assert.equal(
      (await call("write", { body: "one" }, "alice", "acme")).kind,
      "success"
    )
    const result = await call("list", {}, "bob")
    assert.ok(result.kind === "success")
    assert.deepEqual(result.data, { bodies: ["one"] })
    const tenant = await call("tenantOf", {}, "bob")
    assert.ok(tenant.kind === "success")
    // An organization can have this ID too, so the tenant says it isn't one.
    assert.deepEqual(tenant.data, { tenant: defaultTenantId, implicit: true })
  })
})

test("a model with tenant: true adds an indexed tenantId column", () => {
  assert.ok(Object.hasOwn(notesModel.schema.shape, "tenantId"))
  assert.deepEqual((notesModel as { indexes?: unknown }).indexes, ["tenantId"])
  assert.throws(
    () =>
      defineModel(notes, {
        name: "extra",
        primaryKey: { column: "id" },
        schema: z.object({ id: z.string(), tenantId: z.string() }),
        tenant: true,
      }),
    /declares tenantId itself/
  )
})
