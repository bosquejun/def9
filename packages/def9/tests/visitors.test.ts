import assert from "node:assert/strict"
import { test } from "node:test"

import {
  defineConfig,
  defineContract,
  defineEntity,
  defineModule,
  definePermissions,
  mutation,
  query,
  resource,
  successOutput,
} from "@def9/core"
import type { AuthProvider } from "@def9/core/adapters"
import {
  createApp,
  defineAuthProvider,
  defineHandlers,
  defineTenantProvider,
} from "@def9/core/server"
import { z } from "zod"

const permissions = definePermissions({
  read: { description: "Read the wall", visitors: true },
  write: { description: "Write on the wall" },
})
const seen = z.object({
  user: z.string().nullable(),
  granted: z.array(z.string()),
  tenant: z.string().nullable(),
})

/** An app whose auth provider lets everyone do what `open` lists. */
async function startWall(open: Set<string>, tenants = false) {
  const read = {
    auth: permissions.read,
    input: z.object({}),
    output: seen,
  } as const
  const wall = defineModule({
    id: "wall",
    contract: defineContract({
      permissions,
      operations: {
        look: query(read),
        lookHere: query({ ...read, tenant: "optional" }),
        lookInside: query({ ...read, tenant: "required" }),
        write: mutation({
          auth: permissions.write,
          input: z.object({}),
          output: successOutput,
        }),
      },
    }),
    authProvider: async (): Promise<{ default: unknown }> => ({
      default: defineAuthProvider(wall, (): AuthProvider => ({
        resolve: () => null,
        hasPermission: ({ id }) => id === "editor",
        visitorsMay: (name) => open.has(name),
      })),
    }),
    ...(tenants && {
      tenantProvider: async (): Promise<{ default: unknown }> => ({
        default: defineTenantProvider(wall, () => ({
          resolve: ({ tenant }) =>
            tenant === "acme" ? { id: "acme", roles: [] } : null,
        })),
      }),
    }),
  })
  const answer = async ({
    authUser,
    tenant,
    grantedPermissions,
  }: {
    authUser: { id: string } | null
    tenant: { id: string } | undefined
    grantedPermissions: () => Promise<string[]>
  }) => ({
    user: authUser?.id ?? null,
    granted: await grantedPermissions(),
    tenant: tenant?.id ?? null,
  })
  const app = createApp(
    defineConfig({ modules: [wall] }),
    defineHandlers(wall, {
      look: answer,
      lookHere: answer,
      lookInside: answer,
      write: () => ({ success: true as const }),
    })
  )
  await app.start()
  const runner = app.modules[0]
  return {
    visit: (name: string, tenant?: string) =>
      runner.invoke(name, {}, { credentials: { tenant } }),
    as: (id: string, name: string) =>
      runner.invoke(name, {}, { authUser: { id } }),
    close: () => app.close(),
  }
}

test("a permission marked for visitors opens only once the provider says so", async () => {
  const open = new Set<string>()
  const app = await startWall(open)
  try {
    assert.equal((await app.visit("look")).kind, "unauthenticated")
    assert.equal((await app.as("ada", "look")).kind, "forbidden")

    open.add("wall:read")
    assert.deepEqual(await app.visit("look"), {
      kind: "success",
      data: { user: null, granted: ["wall:read"], tenant: null },
    })
    // Signing in never takes away what a visitor may do.
    assert.deepEqual(await app.as("ada", "look"), {
      kind: "success",
      data: { user: "ada", granted: ["wall:read"], tenant: null },
    })

    open.delete("wall:read")
    assert.equal((await app.visit("look")).kind, "unauthenticated")
  } finally {
    await app.close()
  }
})

test("a permission without the mark stays closed, whatever the provider says", async () => {
  const app = await startWall(new Set(["wall:read", "wall:write"]))
  try {
    assert.equal((await app.visit("write")).kind, "unauthenticated")
    assert.equal((await app.as("ada", "write")).kind, "forbidden")
    assert.equal((await app.as("editor", "write")).kind, "success")
  } finally {
    await app.close()
  }
})

test("a visitor reaches no tenant, and learns nothing about which exist", async () => {
  const app = await startWall(new Set(["wall:read"]), true)
  try {
    assert.equal((await app.visit("lookHere")).kind, "success")
    for (const name of ["lookHere", "lookInside"]) {
      for (const tenant of ["acme", "missing"]) {
        assert.equal(
          (await app.visit(name, tenant)).kind,
          "unauthenticated",
          `${name} in ${tenant}`
        )
      }
    }
    assert.equal((await app.visit("lookInside")).kind, "unauthenticated")
  } finally {
    await app.close()
  }
})

test("without organizations, visitors reach operations that run in a tenant", async () => {
  const app = await startWall(new Set(["wall:read"]))
  try {
    assert.equal((await app.visit("lookInside")).kind, "success")
  } finally {
    await app.close()
  }
})

test("a contract refuses to keep something for a caller who may not exist", () => {
  assert.throws(
    () =>
      mutation({
        auth: permissions.read,
        idempotent: true,
        input: z.object({}),
        output: successOutput,
      }),
    /can't be idempotent/
  )
  const Note = defineEntity({ schema: { text: z.string(), by: z.string() } })
  const owned = { auth: permissions.read, ownedBy: "by" } as const
  assert.throws(() => resource(Note, owned), /visitor can't be stored/)
  assert.ok(resource(Note, { ...owned, operations: ["list", "get"] }))
})

test("types say that a marked permission may have no caller", () => {
  const module = defineModule({
    id: "typed",
    contract: defineContract({
      permissions,
      operations: {
        read: query({
          auth: permissions.read,
          input: z.object({}),
          output: z.object({ id: z.string() }),
        }),
        write: query({
          auth: permissions.write,
          input: z.object({}),
          output: z.object({ id: z.string() }),
        }),
      },
    }),
  })
  assert.ok(
    defineHandlers(module, {
      // @ts-expect-error authUser can be null here.
      read: ({ authUser }) => ({ id: authUser.id }),
      write: ({ authUser }) => ({ id: authUser.id }),
    })
  )
})
