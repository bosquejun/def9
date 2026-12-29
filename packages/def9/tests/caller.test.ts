import assert from "node:assert/strict"
import { test, type TestContext } from "node:test"

import {
  Def9Error,
  defineConfig,
  defineContract,
  defineEntity,
  defineLogger,
  defineModule,
  mutation,
  query,
  resource,
} from "@def9/core"
import type { AuthProvider } from "@def9/core/adapters"
import { createApp, defineHandlers, type PublicApi } from "@def9/core/server"
import { z } from "zod"

const who = z.object({ id: z.string().nullable(), ip: z.string().nullable() })
const token = "a".repeat(32)
const expiresAt = "2030-01-01T00:00:00.000Z"
const io = { input: z.object({}), output: who } as const

const once = { max: 1, window: "1h", by: "ip" } as const
const operations = {
  open: query({ ...io, auth: "public" }),
  mine: query({ ...io, auth: "authenticated", rateLimit: once }),
  signIn: mutation({ ...io, auth: "public", rateLimit: once }),
}
const desk = defineModule({
  id: "desk",
  contract: defineContract({ operations }),
})
/** The same module, loaded a second time by a bundler. */
const sameDesk = defineModule({
  id: "desk",
  contract: defineContract({ operations }),
})
/** The module from a newer version of its package. */
const newerDesk = defineModule({
  id: "desk",
  contract: defineContract({
    operations: { ...operations, added: query({ ...io, auth: "public" }) },
  }),
})

const auth: AuthProvider = {
  resolve: ({ cookie }) => (cookie?.includes(token) ? { id: "usr_ada" } : null),
  hasPermission: () => false,
}

async function startDesk(t: TestContext) {
  const answer = ({
    authUser,
    ip,
  }: {
    authUser: { id: string } | null
    ip?: string
  }) => ({ id: authUser?.id ?? null, ip: ip ?? null })
  const app = createApp(
    defineConfig({
      logger: defineLogger({ write() {} }),
      modules: [{ module: desk, auth }],
    }),
    defineHandlers(desk, {
      open: answer,
      mine: answer,
      signIn(context) {
        context.session.set(token, { expiresAt })
        return answer(context)
      },
    })
  )
  t.after(() => app.close())
  await app.start()
  return app
}

const failsWith = (code: string) => (error: unknown) =>
  error instanceof Def9Error && error.code === code

test("a caller's operations run as whoever sent the request", async (t) => {
  const app = await startDesk(t)
  const ada = await app.caller({
    cookie: `__Host-def9_session=${token}`,
    ip: "192.0.2.1",
  })
  assert.equal(ada.user?.id, "usr_ada")
  const { data } = await ada.api(desk).mine()
  assert.deepEqual(data, { id: "usr_ada", ip: "192.0.2.1" })

  const nobody = await app.caller({})
  assert.equal(nobody.user, null)
  await assert.rejects(nobody.api(desk).mine(), failsWith("UNAUTHENTICATED"))
})

test("a caller's mutations count towards rate limits, and their queries don't", async (t) => {
  const app = await startDesk(t)
  const caller = await app.caller({
    cookie: `__Host-def9_session=${token}`,
    ip: "192.0.2.1",
  })
  for (let time = 0; time < 3; time++) await caller.api(desk).mine()
  await caller.api(desk).signIn()
  await assert.rejects(caller.api(desk).signIn(), failsWith("RATE_LIMITED"))
})

test("a caller hears about session changes", async (t) => {
  const app = await startDesk(t)
  const effects: unknown[] = []
  const caller = await app.caller(
    { ip: "192.0.2.1" },
    { onSession: (effect) => effects.push(effect) }
  )
  await caller.api(desk).signIn()
  assert.deepEqual(effects, [{ token, expiresAt }])
})

test("asPublic() calls open operations as nobody, and offers no others", async (t) => {
  const app = await startDesk(t)
  const api = app.api(desk).asPublic()
  assert.deepEqual((await api.open()).data, { id: null, ip: null })
  await assert.rejects(
    // @ts-expect-error The operation isn't public.
    async () => api.mine(),
    failsWith("UNAUTHENTICATED")
  )
})

test("asPublic() offers a resource only when it is public", () => {
  const entity = defineEntity({ schema: { title: z.string() } })
  const shelf = defineModule({
    id: "shelf",
    contract: defineContract({
      operations: {
        books: resource(entity, { auth: "public", operations: ["list"] }),
        loans: resource(entity, {
          auth: "authenticated",
          operations: ["list"],
        }),
      },
    }),
  })
  const names: (keyof PublicApi<typeof shelf>)[] = ["books"]
  // @ts-expect-error Loans need a signed-in caller.
  names.push("loans")
  assert.equal(names.length, 2)
})

test("another copy of a module reaches the installed one by its ID", async (t) => {
  const app = await startDesk(t)
  const { data } = await app.api(sameDesk).asPublic().open()
  assert.equal(data.id, null)
})

test("an operation that only another version has says so", async (t) => {
  const app = await startDesk(t)
  // A page's copy has the type of the installed module, whatever its version.
  const api = app.api(newerDesk).asPublic()
  await assert.rejects(
    (api as unknown as { added(): Promise<unknown> }).added(),
    /no operation desk\.added.*different versions/
  )
})

test("an app doesn't start a framework that starts Def9", async () => {
  const app = createApp(
    defineConfig({
      framework: { startsDef9: true, name: "Next.js", commands: "next dev" },
      modules: [],
    })
  )
  await assert.rejects(app.start(), /Next\.js starts this app.*next dev/)
})
