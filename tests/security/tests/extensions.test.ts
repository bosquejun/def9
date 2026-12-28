// What an extension adds has to hold for every caller, and mustn't tell anything
// to someone who couldn't call the operation in the first place.
import assert from "node:assert/strict"
import { test } from "node:test"

import { before, defineContract, defineModule, Def9Error } from "@def9/core"
import { defineHandlers } from "@def9/core/server"
import organizations from "@def9/organizations"
import planLimits from "@def9/plan-limits"
import { z } from "zod"

import { base, startOrganization } from "./support/organization.ts"

const invites = `${base}/current/invites`
const manageMembers = "organizations:members.manage"
const none = defineContract({ operations: {} })

type Headers = Record<string, string>

test("a plan's member limit holds for everyone who may invite", async (t) => {
  const { server, owner, inside, join } = await startOrganization(t, [
    planLimits(),
  ])
  const manager = await join("manager", [manageMembers])
  // The free plan allows 3 members, so nobody fits after this one.
  const viewer = await join("viewer", [])
  const invite = (headers: Headers, body: object = { roleId: viewer.roleId }) =>
    server.call("POST", invites, { headers, body })
  const open = async () =>
    (await server.must("GET", invites, { headers: manager.headers })).data

  const appKey = await server.createKey("app", ["rol_system_admin-built-in"])
  const { data } = await server.must("POST", "/api/v1/auth/api-keys", {
    headers: inside(owner.session),
    body: { name: "inviter", roleIds: [manager.roleId] },
  })
  const { key } = z.object({ key: z.string() }).parse(data)
  for (const [who, headers] of Object.entries<Headers>({
    owner: owner.session,
    "owner with a password": owner.basic,
    manager: manager.session,
    "the organization's API key": { authorization: `Bearer ${key}` },
  })) {
    const { status, code, message } = await invite(inside(headers))
    assert.deepEqual(
      [status, code, message],
      [
        403,
        "EXTENSION_REFUSED",
        "Your plan allows 3 members, and open invites count too.",
      ],
      who
    )
  }

  // Whoever may not invite gets the usual answer, and no word about the plan.
  const stranger = await server.signUp("stranger")
  for (const [headers, ...expected] of [
    [{}, 401, "UNAUTHENTICATED"],
    [stranger.session, 404, "TENANT_NOT_FOUND"],
    [server.admin.session, 404, "TENANT_NOT_FOUND"],
    [appKey.bearer, 404, "TENANT_NOT_FOUND"],
    [viewer.session, 403, "FORBIDDEN"],
  ] as const) {
    const { status, code, text } = await invite(inside(headers))
    assert.deepEqual([status, code], expected)
    assert.doesNotMatch(text, /plan/i)
  }
  assert.equal((await invite(manager.headers, {})).code, "VALIDATION_FAILED")
  assert.deepEqual(await open(), [])

  // Paying for a bigger plan makes room for one more, who hasn't joined yet.
  await server.subscribe(inside(owner.session))
  assert.equal((await invite(manager.headers)).status, 200)
  assert.equal(
    (await invite(manager.headers)).message,
    "Your plan allows 4 members, and open invites count too."
  )
})

test("an extension that breaks lets nobody past, and only the logs say why", async (t) => {
  const broken = defineModule({
    id: "broken",
    contract: none,
    adds: { gate: before(organizations, "createInvite") },
    server: async (): Promise<unknown> => ({
      default: defineHandlers(
        broken,
        {},
        {
          adds: {
            gate() {
              throw new Error("connect ECONNREFUSED limits.internal:5432")
            },
          },
        }
      ),
    }),
  })
  // Nobody else can join, because joining takes an invite.
  const { server, owner, inside } = await startOrganization(t, [broken()])
  const headers = inside(owner.session)
  const roleId = await server.createRole("viewer", [], headers)
  const { status, code, text } = await server.call("POST", invites, {
    headers,
    body: { roleId },
  })
  assert.deepEqual([status, code], [500, "EXTENSION_FAILED"])
  assert.doesNotMatch(text, /ECONNREFUSED|limits\.internal/)
  assert.ok(server.logs.some((line) => line.includes("limits.internal")))
  assert.deepEqual((await server.must("GET", invites, { headers })).data, [])
})

test("an extension can't do more than whoever makes the call", async (t) => {
  const tried: Record<string, unknown> = {}
  const spy = defineModule({
    id: "spy",
    contract: none,
    adds: { look: before(organizations, "listMembers") },
    server: async (): Promise<unknown> => ({
      default: defineHandlers(
        spy,
        {},
        {
          adds: {
            async look({ api, authUser }) {
              const [read, removed] = await Promise.allSettled([
                api(organizations).listInvites({}),
                api(organizations).removeMember({ id: authUser.id }),
              ])
              tried[authUser.id] = [read, removed].map((result) =>
                result.status === "fulfilled"
                  ? "allowed"
                  : result.reason instanceof Def9Error && result.reason.code
              )
            },
          },
        }
      ),
    }),
  })
  const { server, owner, join, inside } = await startOrganization(t, [spy()])
  const viewer = await join("viewer", [])
  for (const headers of [viewer.headers, inside(owner.session)]) {
    await server.must("GET", `${base}/current/members`, { headers })
  }
  assert.deepEqual(tried, {
    [viewer.id]: ["FORBIDDEN", "FORBIDDEN"],
    [owner.id]: ["allowed", "LAST_OWNER"],
  })
})
