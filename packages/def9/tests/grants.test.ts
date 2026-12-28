import assert from "node:assert/strict"
import { test } from "node:test"

import {
  defineConfig,
  defineContract,
  defineModule,
  definePermissions,
  mutation,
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
  invite: { description: "Invite people" },
  rename: { description: "Rename the team" },
})

/** Starts an app whose auth provider is loaded at startup, as auth's is. */
async function startApp(provider: AuthProvider) {
  const team = defineModule({
    id: "team",
    contract: defineContract({
      permissions,
      operations: {
        inspect: mutation({
          input: z.object({ userId: z.string() }),
          output: z.object({
            invite: z.boolean(),
            rename: z.boolean(),
            grant: z.boolean(),
          }),
        }),
        give: mutation({
          input: z.object({ role: z.string() }),
          output: z.object({ allowed: z.boolean() }),
        }),
      },
    }),
    authProvider: async (): Promise<{ default: unknown }> => ({
      default: defineAuthProvider(team, () => provider),
    }),
  })
  const app = createApp(
    defineConfig({ modules: [team] }),
    defineHandlers(team, {
      inspect: async ({ input, accessOf }) => {
        const access = accessOf(input.userId)
        return {
          invite: await access.can(permissions.invite),
          rename: await access.can(permissions.rename),
          grant: await access.canGrantRoles(["viewer"]),
        }
      },
      give: async ({ input, canGrantRoles }) => ({
        allowed: await canGrantRoles([input.role]),
      }),
    })
  )
  await app.start()
  return {
    give: (role: string) =>
      app.modules[0].invoke("give", { role }, { authUser: { id: "ada" } }),
    inspect: (userId: string) =>
      app.modules[0].invoke("inspect", { userId }, { authUser: { id: "ada" } }),
    close: () => app.close(),
  }
}

const base = { resolve: () => null, hasPermission: () => true }

test("handlers ask the auth provider which roles the caller may give", async () => {
  const app = await startApp({
    ...base,
    canGrantRoles: ({ id }, roles) =>
      id === "ada" && roles.every((role) => role === "viewer"),
  })
  try {
    for (const [role, allowed] of [
      ["viewer", true],
      ["owner", false],
    ] as const) {
      assert.deepEqual(await app.give(role), {
        kind: "success",
        data: { allowed },
      })
    }
  } finally {
    await app.close()
  }
})

test("a provider that can't compare roles never allows giving one", async () => {
  const app = await startApp(base)
  try {
    await assert.rejects(app.give("viewer"), /must implement canGrantRoles/)
  } finally {
    await app.close()
  }
})

test("handlers can ask what someone other than the caller may do", async () => {
  const app = await startApp({
    ...base,
    hasPermission: ({ id }, name) => id === "bob" && name === "team:invite",
    canGrantRoles: ({ id }) => id === "bob",
  })
  try {
    assert.deepEqual(await app.inspect("bob"), {
      kind: "success",
      data: { invite: true, rename: false, grant: true },
    })
    assert.deepEqual(await app.inspect("eve"), {
      kind: "success",
      data: { invite: false, rename: false, grant: false },
    })
  } finally {
    await app.close()
  }
})

test("what a removed account left behind may do nothing", async () => {
  const asked: string[] = []
  const app = await startApp({
    ...base,
    canGrantRoles: () => true,
    accountExists: (id) => {
      asked.push(id)
      return id !== "gone"
    },
  })
  try {
    const allowed = { invite: true, rename: true, grant: true }
    const refused = { invite: false, rename: false, grant: false }
    assert.deepEqual(await app.inspect("gone"), {
      kind: "success",
      data: refused,
    })
    assert.deepEqual(await app.inspect("bob"), {
      kind: "success",
      data: allowed,
    })
    assert.deepEqual(new Set(asked), new Set(["gone", "bob"]))
  } finally {
    await app.close()
  }
})

test("a role held in a tenant never grants an app-wide permission", async () => {
  const declared = definePermissions({
    all: { description: "See every report", scope: "app" },
    own: { description: "See the tenant's reports" },
  })
  assert.equal(declared.all.scope, "app")
  assert.equal(declared.own.scope, "tenant")
  const report = defineModule({
    id: "report",
    contract: defineContract({
      permissions: declared,
      operations: {
        all: mutation({
          auth: declared.all,
          tenant: "required",
          input: z.object({}),
          output: z.object({ granted: z.array(z.string()) }),
        }),
        own: mutation({
          auth: declared.own,
          tenant: "required",
          input: z.object({}),
          output: z.object({ granted: z.array(z.string()) }),
        }),
      },
    }),
    // Staff hold every permission app-wide, and members in the tenant only.
    authProvider: async (): Promise<{ default: unknown }> => ({
      default: defineAuthProvider(report, () => ({
        resolve: ({ authorization: id }) => (id ? { id } : null),
        hasPermission: ({ id }, _name, scope) =>
          id === "staff" || scope?.roles.includes("member") === true,
      })),
    }),
    tenantProvider: async (): Promise<{ default: unknown }> => ({
      default: defineTenantProvider(report, () => ({
        resolve: ({ tenant }) => ({ id: tenant, roles: ["member"] }),
      })),
    }),
  })
  const answer = async ({
    grantedPermissions,
  }: {
    grantedPermissions(): Promise<string[]>
  }) => ({ granted: await grantedPermissions() })
  const app = createApp(
    defineConfig({ modules: [report] }),
    defineHandlers(report, { all: answer, own: answer })
  )
  await app.start()
  try {
    const call = (name: string, id: string) =>
      app.modules[0].invoke(
        name,
        {},
        { credentials: { authorization: id, tenant: "acme" } }
      )
    assert.equal((await call("all", "ada")).kind, "forbidden")
    assert.deepEqual(await call("own", "ada"), {
      kind: "success",
      data: { granted: ["report:own"] },
    })
    assert.equal((await call("all", "staff")).kind, "success")
  } finally {
    await app.close()
  }
})

test("removing an account asks the tenants first, and tells why not", async () => {
  const accounts = defineModule({
    id: "accounts",
    contract: defineContract({
      operations: {
        close: mutation({
          auth: "public",
          input: z.object({ userId: z.string() }),
          output: successOutput,
          errors: ["IN_USE"],
        }),
      },
    }),
    authProvider: async (): Promise<{ default: unknown }> => ({
      default: defineAuthProvider(accounts, () => base),
    }),
    tenantProvider: async (): Promise<{ default: unknown }> => ({
      default: defineTenantProvider(accounts, () => ({
        resolve: () => null,
        leaveTenants: (userId) => (userId === "ada" ? "Ada owns Acme." : null),
      })),
    }),
  })
  const app = createApp(
    defineConfig({ modules: [accounts] }),
    defineHandlers(accounts, {
      close: async ({ input, leaveTenants }) => {
        await leaveTenants(input.userId)
        return { success: true }
      },
    })
  )
  await app.start()
  try {
    const close = (userId: string) => app.modules[0].invoke("close", { userId })
    assert.deepEqual(await close("ada"), {
      kind: "operation_error",
      code: "IN_USE",
      errorKind: "conflict",
      message: "Ada owns Acme.",
    })
    assert.equal((await close("bob")).kind, "success")
  } finally {
    await app.close()
  }
})
