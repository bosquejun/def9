import assert from "node:assert/strict"
import { test } from "node:test"
import { fileURLToPath } from "node:url"

import {
  defineConfig,
  defineContract,
  defineEntity,
  defineLogger,
  defineModule,
  ipGroup,
  memoryRateLimit,
  query,
  resource,
  type Module,
} from "@def9/core"
import type { RateLimitProvider } from "@def9/core/adapters"
import {
  createApp,
  defineHandlers,
  defineServerModule,
  defineService,
} from "@def9/core/server"
import ts from "typescript"
import { z } from "zod"

import { flattenOperations } from "../dist/contract/resource.js"
import { createRateLimiter } from "../dist/rate-limit/limiter.js"
import { testRateLimitStore } from "./support/rate-limit-store.ts"

const output = z.object({ ok: z.boolean() })
const door = defineModule({
  id: "door",
  contract: defineContract({
    operations: {
      knock: query({
        auth: "public",
        rateLimit: { max: 2, window: "1m" },
        input: z.object({}),
        output,
      }),
      ring: query({
        auth: "public",
        rateLimit: { max: 2, window: "1m", by: "ip" },
        input: z.object({}),
        output,
      }),
      guess: query({
        auth: "public",
        errors: ["RATE_LIMITED"],
        input: z.object({ code: z.string() }),
        output,
      }),
    },
  }),
})
const locks = defineService(door, {
  lifetime: "module",
  setup: ({ rateLimit }) => ({
    async open(code: string) {
      const attempt = await rateLimit.attempt([
        { name: "lock", key: "front", max: 2, window: "1m" },
      ])
      const ok = code === "right"
      if (ok) await attempt.succeeded()
      return { ok }
    },
  }),
})

type RateLimitConfig = NonNullable<
  NonNullable<Parameters<typeof defineConfig>[0]["security"]>["rateLimit"]
>

async function startDoor(rateLimit?: RateLimitConfig | false) {
  const logs: string[] = []
  const app = createApp(
    defineConfig({
      logger: defineLogger({
        write: ({ message }) => void logs.push(message),
      }),
      security: { rateLimit },
      modules: [
        defineServerModule(door, {
          auth: {
            resolve: ({ authorization }) =>
              authorization ? { id: authorization } : null,
            hasPermission: () => false,
          },
        }),
      ],
    }),
    defineHandlers(door, {
      knock: () => ({ ok: true }),
      ring: () => ({ ok: true }),
      guess: ({ input, use }) => use(locks).open(input.code),
    })
  )
  await app.start()
  const [runner] = app.modules
  return {
    app,
    logs,
    async call(
      name: string,
      {
        input = {},
        ...credentials
      }: {
        input?: object
        ip?: string
        authorization?: string
      } = {}
    ) {
      return (await runner.invoke(name, input, { credentials })).kind
    },
  }
}

test("memoryRateLimit() meets the store contract", (t) =>
  testRateLimitStore(t, async () =>
    memoryRateLimit().open({
      logger: (await startDoor()).app.logger,
      database: undefined,
    })
  ))

test("memoryRateLimit() drops its oldest counter at maxKeys", async () => {
  const { logger } = (await startDoor()).app
  const store = await memoryRateLimit({ maxKeys: 2 }).open({
    logger,
    database: undefined,
  })
  for (const key of ["a", "b", "c"]) await store.add(key, 1, 60_000)
  assert.equal((await store.add("b", 1, 60_000)).count, 2)
  assert.equal((await store.add("a", 1, 60_000)).count, 1)
})

test("operations refuse callers over their limit", async () => {
  const { app, call } = await startDoor()
  const ip = "192.0.2.1"
  assert.equal(await call("knock", { ip }), "success")
  assert.equal(await call("knock", { ip }), "success")
  assert.equal(await call("knock", { ip }), "rate_limited")
  assert.equal(await call("knock", { ip: "192.0.2.2" }), "success")

  // A signed-in caller has their own limit, wherever they call from.
  for (const ip of ["192.0.2.1", "192.0.2.3"]) {
    assert.equal(await call("knock", { ip, authorization: "ada" }), "success")
  }
  assert.equal(
    await call("knock", { ip: "192.0.2.4", authorization: "ada" }),
    "rate_limited"
  )
  // by: "ip" ignores who is signed in.
  await call("ring", { ip, authorization: "ada" })
  await call("ring", { ip, authorization: "bob" })
  assert.equal(await call("ring", { ip, authorization: "cy" }), "rate_limited")

  // In-process calls skip the limits on requests.
  for (let count = 0; count < 5; count++) {
    await app.api(door).as({ id: "ada" }).knock()
  }
  await app.close()
})

test("services can count only failures, and simultaneous guesses can't slip past", async () => {
  const { app, call } = await startDoor()
  const guess = (code: string) => call("guess", { input: { code } })
  for (let count = 0; count < 5; count++) {
    assert.equal(await guess("right"), "success")
  }
  const burst = await Promise.all(
    Array.from({ length: 20 }, () => guess("wrong"))
  )
  assert.equal(burst.filter((kind) => kind === "success").length, 2)
  assert.equal(await guess("right"), "rate_limited")
  await assert.rejects(
    app.api(door).as({ id: "ada" }).guess({ code: "right" }),
    { code: "RATE_LIMITED", kind: "rate_limited" }
  )
  await app.close()
})

test("an app can change limits or turn them off", async () => {
  const ip = "192.0.2.1"
  const changed = await startDoor({
    operations: { "door.knock": { max: 1, window: "1h" }, "door.ring": false },
  })
  assert.equal(await changed.call("knock", { ip }), "success")
  assert.equal(await changed.call("knock", { ip }), "rate_limited")
  const off = await startDoor(false)
  for (let count = 0; count < 5; count++) {
    assert.equal(await changed.call("ring", { ip }), "success")
    assert.equal(await off.call("knock", { ip }), "success")
    assert.equal(
      await off.call("guess", { input: { code: "wrong" } }),
      "success"
    )
  }
  assert.throws(
    () =>
      defineConfig({
        modules: [],
        security: { rateLimit: { operations: { "door.nock": false } } },
      }),
    /Unknown operation door\.nock/
  )
  assert.throws(() =>
    query({
      rateLimit: { max: 1, window: "soon" as "1m" },
      input: z.object({}),
      output,
    })
  )
})

test("the most specific limit wins, and the app's default is the fallback", async () => {
  const Book = defineEntity({ schema: { title: z.string() } })
  const limit = (max: number) => ({ max, window: "1m" }) as const
  const open = { auth: "public", input: z.object({}), output } as const
  const library = defineModule({
    id: "library",
    contract: defineContract({
      entity: Book,
      operations: {
        plain: query(open),
        declared: query({ ...open, rateLimit: limit(3) }),
        unlimited: query({ ...open, rateLimit: false }),
        books: resource(Book, { auth: "public", rateLimit: limit(2) }),
        drafts: resource(Book, { auth: "public", path: "/drafts" }),
      },
    }),
  })
  const { logger } = (await startDoor()).app
  function limits(
    settings: Omit<Parameters<typeof createRateLimiter>[0], "logger"> = {}
  ) {
    const limiter = createRateLimiter({ logger, ...settings })
    return Object.fromEntries(
      flattenOperations(library.contract.operations).map(
        ([name, { rateLimit }]) => [
          name,
          limiter.operationLimit("library", name, rateLimit)?.max,
        ]
      )
    )
  }
  const declared = limits()
  assert.equal(declared.plain, undefined)
  assert.equal(declared.declared, 3)
  assert.equal(declared.unlimited, undefined)
  assert.equal(declared["books.list"], 2)
  assert.equal(declared["books.remove"], 2)
  assert.equal(declared["drafts.list"], undefined)

  const configured = limits({
    default: limit(9),
    operations: {
      "library.declared": limit(5),
      "library.books.create": limit(1),
      "library.books.list": false,
      "library.unlimited": limit(7),
    },
  })
  assert.equal(configured.plain, 9)
  assert.equal(configured["drafts.list"], 9)
  assert.equal(configured.declared, 5)
  assert.equal(configured.unlimited, 7)
  assert.equal(configured["books.create"], 1)
  assert.equal(configured["books.list"], undefined)
  assert.equal(configured["books.get"], 2)
  assert.equal(limits({ default: limit(9) }).unlimited, undefined)
  assert.deepEqual(
    Object.values(limits({ enabled: false, default: limit(9) })).filter(
      (max) => max !== undefined
    ),
    []
  )
})

test("the app's default limits requests, counting each operation separately", async () => {
  const { app, call } = await startDoor({ default: { max: 1, window: "1m" } })
  const guess = { input: { code: "right" }, ip: "192.0.2.1" }
  assert.equal(await call("guess", guess), "success")
  assert.equal(await call("guess", guess), "rate_limited")
  // The contract's own limit of 2 still applies here.
  assert.equal(await call("knock", { ip: guess.ip }), "success")
  assert.equal(await call("knock", { ip: guess.ip }), "success")
  assert.equal(await call("knock", { ip: guess.ip }), "rate_limited")
  await app.close()
})

test("limits name the operations of the installed modules", () => {
  const limit = { max: 1, window: "1m" } as const
  const Book = defineEntity({ schema: { title: z.string() } })
  const library = defineModule({
    id: "library",
    contract: defineContract({
      entity: Book,
      operations: { books: resource(Book, { operations: ["list"] }) },
    }),
  })
  const auth = { resolve: () => null, hasPermission: () => false }
  const modules = [door, defineServerModule(library, { auth })] as const
  defineConfig({
    modules,
    security: {
      rateLimit: {
        operations: { "door.knock": false, "library.books.list": limit },
      },
    },
  })
  assert.throws(() =>
    defineConfig({
      modules,
      // @ts-expect-error The contract doesn't declare this operation.
      security: { rateLimit: { operations: { "door.nock": limit } } },
    })
  )
  assert.throws(() =>
    defineConfig({
      modules,
      // @ts-expect-error The resource doesn't generate this operation.
      security: { rateLimit: { operations: { "library.books.get": limit } } },
    })
  )
  assert.throws(() =>
    defineConfig({
      modules: [door],
      // @ts-expect-error The app doesn't install this module.
      security: { rateLimit: { operations: { "library.books.list": limit } } },
    })
  )
  // A list whose modules aren't known exactly accepts any name until it loads.
  const loaded: Module[] = [door]
  defineConfig({
    modules: loaded,
    security: { rateLimit: { operations: { "door.knock": limit } } },
  })
})

test("the editor suggests operation names", () => {
  const filename = fileURLToPath(
    new URL("rate-limit.fixture.ts", import.meta.url)
  )
  const source = `
    import { defineConfig, defineContract, defineModule, query } from "@def9/core"
    import { z } from "zod"
    const ping = query({ auth: "public", input: z.object({}), output: z.object({}) })
    const door = defineModule({ id: "door", contract: defineContract({ operations: { knock: ping, ring: ping } }) })
    defineConfig({
      security: { rateLimit: { operations: { "/*name*/": false } } },
      modules: [door],
    })
  `
  const service = ts.createLanguageService({
    getCurrentDirectory: ts.sys.getCurrentDirectory,
    readFile: ts.sys.readFile,
    readDirectory: ts.sys.readDirectory,
    directoryExists: ts.sys.directoryExists,
    getDirectories: ts.sys.getDirectories,
    getCompilationSettings: () => ({
      module: ts.ModuleKind.NodeNext,
      moduleResolution: ts.ModuleResolutionKind.NodeNext,
      target: ts.ScriptTarget.ES2022,
      strict: true,
    }),
    getScriptFileNames: () => [filename],
    getScriptVersion: () => "1",
    getScriptSnapshot(name) {
      const text = name === filename ? source : ts.sys.readFile(name)
      return text === undefined ? undefined : ts.ScriptSnapshot.fromString(text)
    },
    fileExists: (name) => name === filename || ts.sys.fileExists(name),
    getDefaultLibFileName: ts.getDefaultLibFilePath,
  })
  const completions = service.getCompletionsAtPosition(
    filename,
    source.indexOf("/*name*/"),
    {}
  )
  service.dispose()
  assert.deepEqual(completions?.entries.map(({ name }) => name).sort(), [
    "door.knock",
    "door.ring",
  ])
})

test("a failing store lets requests through and logs the error", async () => {
  let closed = 0
  const broken: RateLimitProvider = {
    open: () => ({
      add: () => Promise.reject(new Error("connection lost")),
      reset: () => {},
      close: () => void closed++,
    }),
  }
  const { app, call, logs } = await startDoor({ store: broken })
  for (let count = 0; count < 5; count++) {
    assert.equal(await call("knock", { ip: "192.0.2.1" }), "success")
  }
  assert.ok(logs.some((message) => message.includes("store failed")))
  await app.close()
  assert.equal(closed, 1)

  const unavailable: RateLimitProvider = {
    open: () => Promise.reject(new Error("no such host")),
  }
  await assert.rejects(startDoor({ store: unavailable }), /no such host/)
})

test("limits by IP are skipped, with one warning, when the host passes none", async () => {
  const { app, call, logs } = await startDoor()
  for (let count = 0; count < 5; count++) {
    assert.equal(await call("ring"), "success")
  }
  assert.equal(
    logs.filter((message) => message.includes("IP address")).length,
    1
  )
  await app.close()
})

test("addresses in one IPv6 /64 share a limit", () => {
  assert.equal(ipGroup("192.0.2.1"), "192.0.2.1")
  assert.equal(ipGroup("::ffff:192.0.2.1"), "192.0.2.1")
  assert.equal(ipGroup("2001:DB8:0:1::5"), "2001:db8:0:1")
  assert.equal(ipGroup("2001:db8::1:a:b:c:d"), ipGroup("2001:db8:0:1:ffff::2"))
  assert.equal(ipGroup("fe80::1%en0"), "fe80:0:0:0")
  assert.notEqual(ipGroup("2001:db8:0:1::5"), ipGroup("2001:db8:0:2::5"))
})
