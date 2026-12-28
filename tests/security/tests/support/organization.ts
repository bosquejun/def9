import type { TestContext } from "node:test"

import type { AppConfig } from "@def9/core"
import { z } from "zod"

import { startServer } from "./app.ts"

export const base = "/api/v1/organizations"
/** The role that holds every permission inside an organization. */
export const ownerRole = "rol_tenant_owner-built-in"

const idSchema = z.object({ id: z.string() })
export const tokenSchema = z.object({ token: z.string() })

/** Starts a multi-tenant app with one organization, and people who can join. */
export async function startOrganization(
  t: TestContext,
  extensions?: AppConfig["modules"]
) {
  const server = await startServer(t, {
    tenants: true,
    limits: false,
    extensions,
  })
  const owner = await server.signUp("owner")

  /** Creates an organization, and returns what sends requests inside it. */
  async function create(headers: Record<string, string>, name: string) {
    const { data } = await server.must("POST", base, {
      headers,
      body: { name },
    })
    const { id } = idSchema.parse(data)
    return { id, "def9-tenant": id }
  }
  const { id, ...tenant } = await create(owner.session, "Acme")
  const inside = (headers: Record<string, string>) => ({
    ...headers,
    ...tenant,
  })

  /** Signs someone up who joins with a role granting these permissions. */
  async function join(name: string, permissions: readonly string[] | "owner") {
    const roleId =
      permissions === "owner"
        ? ownerRole
        : await server.createRole(
            `${name}-role`,
            permissions,
            inside(owner.session)
          )
    const person = await server.signUp(name)
    const invite = await server.must("POST", `${base}/current/invites`, {
      headers: inside(owner.session),
      body: { roleId },
    })
    await server.must("POST", `${base}/invites/accept`, {
      headers: person.session,
      body: { token: tokenSchema.parse(invite.data).token },
    })
    return { ...person, roleId, headers: inside(person.session) }
  }

  /**
   * What a caller gets from each of these routes. The input is empty unless
   * `inputs` has some, because most routes check access before they read it.
   */
  async function outcomes(
    routes: Record<string, unknown>,
    headers: Record<string, string>,
    inputs: Record<string, unknown> = {}
  ) {
    const actual: Record<string, string> = {}
    for (const route of Object.keys(routes)) {
      const [method, path] = route.split(" ")
      const { status, code } = await server.call(
        method,
        path.replace("{id}", "missing"),
        { headers, body: method === "GET" ? undefined : (inputs[route] ?? {}) }
      )
      actual[route] =
        status === 401
          ? "unauthenticated"
          : status === 403
            ? "forbidden"
            : code === "TENANT_NOT_FOUND"
              ? "no tenant"
              : status >= 500
                ? "crashed"
                : "allowed"
    }
    return actual
  }

  return { server, owner, id, create, inside, join, outcomes }
}
