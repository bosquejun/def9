import assert from "node:assert/strict"
import { test } from "node:test"

import {
  defineConfig,
  defineContract,
  defineModule,
  mutation,
  query,
  successOutput,
} from "def9"
import {
  createApp,
  defineAuthProvider,
  defineHandlers,
  defineService,
} from "def9/server"
import { z, ZodError } from "zod"

const contract = defineContract({
  operations: {
    greeting: query({
      auth: "public",
      input: z.object({}),
      output: z.object({ text: z.string() }),
    }),
  },
})

const greet = defineModule({
  id: "greet",
  contract,
  options: z.object({ salutation: z.string().default("Hello") }),
})
const greeter = defineService(greet, {
  setup: ({ options }) => ({
    greet: () => ({ text: `${options.salutation}, world` }),
  }),
})
const handlers = defineHandlers(greet, {
  greeting: ({ use }) => use(greeter).greet(),
})

async function greetingFor(entry) {
  const app = createApp(defineConfig({ modules: [entry] }), handlers)
  try {
    await app.start()
    return (await app.modules[0].invoke("greeting", {})).data.text
  } finally {
    await app.close()
  }
}

test("calling a module installs it with its parsed options", async () => {
  const installed = greet({ salutation: "Hi" })
  assert.equal(installed.module, greet)
  assert.deepEqual(installed.options, { salutation: "Hi" })
  assert.equal(await greetingFor(installed), "Hi, world")
  assert.equal(await greetingFor(greet()), "Hello, world")
  // Listing the module without a call installs it with its default options.
  assert.equal(await greetingFor(greet), "Hello, world")
  assert.throws(() => greet({ salutation: 1 }), ZodError)
})

test("a module without options takes none", () => {
  const plain = defineModule({ id: "plain", contract })
  assert.deepEqual(plain(), { module: plain, options: undefined })
  assert.throws(() => plain({}), /Module plain does not take options/)
  assert.throws(
    () => defineModule({ id: "plain", contract, options: { not: "zod" } }),
    ZodError
  )
})

test("options without defaults must be passed when installing", () => {
  const strict = defineModule({
    id: "strict",
    contract,
    options: z.object({ apiKey: z.string() }),
  })
  assert.throws(
    () => defineConfig({ modules: [strict] }),
    (error) =>
      error instanceof ZodError &&
      error.issues[0].message.startsWith("Invalid options for module strict:")
  )
  assert.doesNotThrow(() =>
    defineConfig({ modules: [strict({ apiKey: "key" })] })
  )
})

test("a module's authProvider loader builds the app's provider from its options and services at startup", async () => {
  const contract = defineContract({
    operations: {
      whoami: query({
        input: z.object({}),
        output: z.object({ id: z.string() }),
      }),
    },
  })
  const keyOptions = z.object({ key: z.string().default("key") })
  const loads = []
  const identity = defineModule({
    id: "identity",
    contract,
    options: keyOptions,
    authProvider: async () => {
      loads.push("provider")
      return { default: providerDefinition }
    },
  })
  const keys = defineService(identity, {
    lifetime: "module",
    setup: ({ options }) => ({
      matches: (authorization) => authorization === `Bearer ${options.key}`,
    }),
  })
  const providerDefinition = defineAuthProvider(identity, ({ use }) => ({
    resolve: ({ authorization }) =>
      use(keys).matches(authorization) ? { id: "caller" } : null,
    hasPermission: async () => true,
  }))

  assert.doesNotThrow(() => defineConfig({ modules: [identity()] }))
  const app = createApp(
    defineConfig({ modules: [identity({ key: "secret" })] }),
    defineHandlers(identity, { whoami: ({ user }) => ({ id: user.id }) })
  )
  assert.deepEqual(loads, [])
  await app.start()
  assert.deepEqual(loads, ["provider"])
  const [runner] = app.modules
  const call = (authorization) =>
    runner.invoke("whoami", {}, { credentials: { authorization } })
  assert.equal((await runner.invoke("whoami", {})).kind, "unauthenticated")
  assert.equal((await call("Bearer key")).kind, "unauthenticated")
  assert.deepEqual(await call("Bearer secret"), {
    kind: "success",
    data: { id: "caller" },
  })
  await app.close()

  const impostor = defineModule({
    id: "impostor",
    contract,
    authProvider: async () => ({ default: providerDefinition }),
  })
  const broken = createApp(
    defineConfig({ modules: [impostor] }),
    defineHandlers(impostor, { whoami: ({ user }) => ({ id: user.id }) })
  )
  await assert.rejects(broken.start(), {
    message: "Failed to load the auth provider of impostor",
  })
})

test("handlers set and clear the session cookie through the invoke result", async () => {
  const sessions = defineModule({
    id: "sessions",
    contract: defineContract({
      operations: {
        start: mutation({
          auth: "public",
          input: z.object({}),
          output: successOutput,
        }),
        current: query({
          auth: "public",
          input: z.object({}),
          output: z.object({ token: z.string().nullable() }),
        }),
        end: mutation({
          auth: "public",
          input: z.object({}),
          output: successOutput,
        }),
      },
    }),
  })
  const app = createApp(
    defineConfig({ modules: [sessions] }),
    defineHandlers(sessions, {
      start({ session }) {
        session.set("t".repeat(43), { expiresAt: "2099-01-01T00:00:00.000Z" })
        return { success: true }
      },
      current: ({ session }) => ({ token: session.token ?? null }),
      end({ session }) {
        session.clear()
        return { success: true }
      },
    })
  )
  await app.start()
  const [runner] = app.modules
  assert.deepEqual(await runner.invoke("start", {}), {
    kind: "success",
    data: { success: true },
    session: { token: "t".repeat(43), expiresAt: "2099-01-01T00:00:00.000Z" },
  })
  assert.deepEqual(await runner.invoke("end", {}), {
    kind: "success",
    data: { success: true },
    session: null,
  })
  const token = "a".repeat(43)
  const current = (cookie, secure) =>
    runner.invoke("current", {}, { credentials: { cookie, secure } })
  assert.equal(
    (await current(`__Host-def9_session=${token}`)).data.token,
    token
  )
  // Over HTTPS only the __Host- cookie counts; plain HTTP accepts either.
  assert.equal((await current(`def9_session=${token}`)).data.token, null)
  assert.equal(
    (await current(`def9_session=${token}`, false)).data.token,
    token
  )
  assert.equal(
    (
      await current(
        `__Host-def9_session=${token}; __Host-def9_session=${token}`
      )
    ).data.token,
    null
  )
  await app.close()
})
