// OWASP API1:2023. Sends every documented route another organization's IDs, from
// everyone who has no business there, and looks for any trace of its records.
import assert from "node:assert/strict"
import { test } from "node:test"

import { z } from "zod"

import { boards } from "./support/boards.ts"
import { base, ownerRole, startOrganization } from "./support/organization.ts"
import type { Route } from "./support/reference.ts"

type Headers = Record<string, string>
type Caller = {
  name: string
  headers: Headers
  /** Runs the app, so it may see and manage organizations from outside. */
  platform?: true
}

const auth = "/api/v1/auth"
const record = z.looseObject({ id: z.string() })
const keySchema = z.object({ id: z.string(), key: z.string() })

/** These end what the caller signs in with, or their own organization. */
const endsTheCaller = new Set([
  `POST ${auth}/sign-out`,
  `DELETE ${auth}/sessions/{id}`,
  `POST ${auth}/sessions/revoke-others`,
  `POST ${base}/current/leave`,
  `DELETE ${base}/current`,
])

/** What the platform manages on purpose, so it isn't a leak when it works. */
const platformManages = [
  /^(PATCH|DELETE) \/api\/v1\/users/,
  /^(PATCH|DELETE|POST) \/api\/v1\/organizations\/(all|default)/,
  /^POST \/api\/v1\/auth\/password-resets$/,
  /^POST \/api\/v1\/auth\/roles\/assignments/,
  /^POST \/api\/v1\/billing\/(customers|events|plans)/,
]

/** Every request to a route that names one of the other organization's records. */
function* requests(route: Route, ids: readonly string[], cursor: string) {
  const paths = route.path.includes("{id}")
    ? ids.map((id) => ({ path: route.path.replace("{id}", id), sent: id }))
    : [{ path: route.path, sent: "" }]
  const properties = Object.entries(
    ((route.body as { properties?: object } | undefined)?.properties ??
      {}) as Record<string, { type?: unknown }>
  )
  const naming = properties.filter(([name]) => /ids?$/i.test(name))
  for (const { path, sent } of paths) {
    if (route.method === "GET") {
      yield { path, sent }
      for (const { name } of route.query) {
        if (name === "ids")
          yield {
            path: `${path}?${ids.map((id) => `ids=${id}`).join("&")}`,
            sent: ids.join(" "),
          }
        if (name === "search") yield { path: `${path}?search=zebra`, sent }
        if (name === "cursor") yield { path: `${path}?cursor=${cursor}`, sent }
      }
      continue
    }
    const values = Object.fromEntries(
      properties.map(([name, { type }]) => [
        name,
        type === "array" ? [] : type === "integer" ? 1 : "Changed",
      ])
    )
    if (!naming.length) yield { path, sent, body: values }
    for (const id of naming.length ? ids : []) {
      const named = naming.map(([name, { type }]) => [
        name,
        type === "array" ? [id] : id,
      ])
      yield {
        path,
        sent: `${sent} ${id}`,
        body: { ...values, ...Object.fromEntries(named) },
      }
    }
  }
}

test(
  "no route shows or changes anything of another organization",
  {
    timeout: 180_000,
  },
  async (t) => {
    const { server, owner, inside, id, create, join } = await startOrganization(
      t,
      [boards]
    )
    const { must, call } = server
    const post = async (path: string, headers: Headers, body: object) =>
      record.parse((await must("POST", path, { headers, body })).data)

    // Acme's records all have a name that starts with zebra.
    const acme = inside(owner.session)
    const colleague = await join("zebra-colleague", [])
    const former = await join("former", "owner")
    await must("POST", `${base}/current/leave`, {
      headers: former.headers,
      body: {},
    })
    const role = await server.createRole(
      "zebra-role",
      ["organizations:members.manage"],
      acme
    )
    const key = await post(`${auth}/api-keys`, acme, {
      name: "zebra-key",
      roleIds: [role],
    })
    const invite = await post(`${base}/current/invites`, acme, { roleId: role })
    const board = await post("/api/v1/boards", acme, { title: "zebra-board" })
    await post("/api/v1/boards", acme, { title: "zebra-second" })
    await server.subscribe(acme)
    const page = await must("GET", "/api/v1/boards?limit=1", { headers: acme })
    const { cursor } = z
      .object({
        meta: z.object({ pagination: z.object({ nextCursor: z.string() }) }),
      })
      .transform(({ meta }) => ({ cursor: meta.pagination.nextCursor }))
      .parse(JSON.parse(page.text))
    const invoices = z
      .array(record)
      .parse(
        (await must("GET", "/api/v1/billing/invoices", { headers: acme })).data
      )

    /** Everything Acme's owner can see, to notice any change to it. */
    const snapshot = async () => {
      const parts = []
      for (const path of [
        `${base}/current`,
        `${base}/current/members`,
        `${base}/current/invites`,
        `${auth}/roles`,
        `${auth}/roles/permissions/${role}`,
        `${auth}/api-keys`,
        "/api/v1/boards",
        "/api/v1/billing/account",
        "/api/v1/billing/invoices",
      ])
        parts.push((await must("GET", path, { headers: acme })).data)
      return parts
    }
    const before = await snapshot()

    // Eve owns an organization of her own, with the same kinds of records.
    const eve = await server.signUp("eve")
    const globex = await create(eve.session, "Globex")
    const inGlobex = { "def9-tenant": globex["def9-tenant"] }
    const eveKey = keySchema.parse(
      await post(
        `${auth}/api-keys`,
        { ...eve.session, ...inGlobex },
        { name: "globex", roleIds: [ownerRole] }
      )
    )
    const stranger = await server.signUp("stranger")
    const appKey = await server.createKey("app", ["rol_system_admin-built-in"])
    const callers: Caller[] = [
      { name: "another organization's owner", headers: eve.session },
      {
        name: "another organization's key",
        headers: { authorization: `Bearer ${eveKey.key}` },
      },
      { name: "a former owner", headers: former.session },
      { name: "a stranger", headers: stranger.session },
      { name: "nobody", headers: {} },
      { name: "an admin", headers: server.admin.session, platform: true },
      { name: "the app's key", headers: appKey.bearer, platform: true },
    ]
    const people = [owner.id, colleague.id]
    const own = [role, key.id, invite.id, board.id]
    const ids = [id, ...own, ...people, ...invoices.map(({ id }) => id)]
    // Whoever runs the app sees accounts, customers and organizations' names.
    const traces = {
      platform: [
        ...own,
        "zebra-role",
        "zebra-key",
        "zebra-board",
        "zebra-second",
      ],
      others: [...ids, "zebra-", "owner@example.test"],
    }

    const problems: string[] = []
    let sent = 0
    async function attack({ name: who, headers, platform }: Caller) {
      for (const [where, tenant] of Object.entries<Headers>({
        "outside any": {},
        "in Globex": inGlobex,
        "in Acme": { "def9-tenant": id },
        "in Acme, by slug": { "def9-tenant": "acme" },
      })) {
        const theirs = where.startsWith("in Acme")
        for (const route of server.reference.routes) {
          // Only Stripe calls the first, and the second always breaks.
          if (/\/webhooks\/|\/fail$/.test(route.path)) continue
          if (!theirs && endsTheCaller.has(route.name)) continue
          if (theirs && route.path.startsWith(`${auth}/s`)) continue
          // A slug leads to the same check as the ID, so reading is enough.
          if (where.endsWith("slug") && route.method !== "GET") continue
          if (platform && platformManages.some((rule) => rule.test(route.name)))
            continue
          for (const request of requests(route, ids, cursor)) {
            sent += 1
            const { status, text } = await call(route.method, request.path, {
              headers: { ...headers, ...tenant },
              body: request.body,
            })
            const leaked = traces[platform ? "platform" : "others"].filter(
              (trace) => text.includes(trace) && !request.sent.includes(trace)
            )
            if (status >= 500 || (status < 300 && leaked.length))
              problems.push(
                `${who}, ${where}: ${route.method} ${request.path} ${JSON.stringify(request.body) ?? ""} -> ${status} ${leaked.join()} ${text.slice(0, 200)}`
              )
            else if (leaked.length)
              problems.push(`${who}: ${route.name} says ${leaked.join()}`)
          }
        }
      }
    }
    // At once, since thousands of requests one by one take minutes on Postgres.
    await Promise.all(callers.map(attack))
    t.diagnostic(`${sent} requests`)
    assert.deepEqual(problems, [])
    assert.deepEqual(await snapshot(), before)
  }
)
