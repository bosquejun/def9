import assert from "node:assert/strict"
import { mkdir, mkdtemp, rm, writeFile, realpath } from "node:fs/promises"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { test, type TestContext } from "node:test"
import { pathToFileURL } from "node:url"

import {
  bind,
  defineConfig,
  defineContract,
  defineEntity,
  defineModule,
  extension,
  query,
  resource,
} from "@def9/core"
import {
  createApp,
  defineHandlers,
  defineJob,
  defineServerModule,
  defineService,
  findMissingHandlers,
} from "@def9/core/server"
import { z, ZodError } from "zod"

const def9 = JSON.stringify(import.meta.resolve("@def9/core"))
const def9Server = JSON.stringify(import.meta.resolve("@def9/core/server"))
const zod = JSON.stringify(import.meta.resolve("zod"))

const contract = defineContract({
  operations: {
    hello: query({
      auth: "public",
      input: z.object({}),
      output: z.object({ message: z.string() }),
    }),
  },
})

async function write(path: string, content: string) {
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, content)
}

/** Runs the test from an empty app root and removes it afterwards. */
async function useAppRoot(t: TestContext) {
  const root = await realpath(await mkdtemp(join(tmpdir(), "def9 discovery ")))
  const workingDirectory = process.cwd()
  t.after(async () => {
    process.chdir(workingDirectory)
    await rm(root, { recursive: true, force: true })
  })
  process.chdir(root)
  return root
}

test("createApp loads handlers through the module's server loader at startup", async (t) => {
  await useAppRoot(t)
  let loads = 0
  const greet = defineModule({
    id: "greet",
    contract,
    server: async (): Promise<unknown> => {
      loads++
      return {
        default: defineHandlers(greet, {
          hello: () => ({ message: "loaded" }),
        }),
      }
    },
  })
  const app = createApp(defineConfig({ modules: [greet] }))
  t.after(() => app.close())
  assert.equal(loads, 0)
  await app.start()
  assert.equal(loads, 1)
  assert.deepEqual(await app.modules[0].invoke("hello", {}), {
    kind: "success",
    data: { message: "loaded" },
  })
})

test("an installed module package brings its handlers with the module", async (t) => {
  const root = await useAppRoot(t)
  const pkg = join(root, "node_modules", "acme-greet")
  await write(
    join(pkg, "index.js"),
    `import { defineContract, defineModule, query } from ${def9}
    import { z } from ${zod}
    export default defineModule({
      id: "greet",
      contract: defineContract({
        operations: {
          hello: query({ auth: "public", input: z.object({}), output: z.object({ message: z.string() }) }),
        },
      }),
      server: () => import("./server/handlers.js"),
    })`
  )
  await write(
    join(pkg, "server", "handlers.js"),
    `import { defineHandlers } from ${def9Server}
    import greet from "../index.js"
    export default defineHandlers(greet, { hello: () => ({ message: "from package" }) })`
  )
  const { default: greet } = await import(
    pathToFileURL(join(pkg, "index.js")).href
  )
  const app = createApp(defineConfig({ modules: [greet] }))
  t.after(() => app.close())
  await app.start()
  assert.deepEqual(await app.modules[0].invoke("hello", {}), {
    kind: "success",
    data: { message: "from package" },
  })
})

test("a module without a loader falls back to the app's compiled handlers", async (t) => {
  const root = await useAppRoot(t)
  const modulePath = join(root, "dist", "modules", "greet", "index.js")
  await write(
    modulePath,
    `import { defineModule } from ${def9}
    import { contract } from ${JSON.stringify(
      pathToFileURL(join(root, "contract.js")).href
    )}
    export default defineModule({ id: "greet", contract })`
  )
  await write(
    join(root, "contract.js"),
    `import { defineContract, query } from ${def9}
    import { z } from ${zod}
    export const contract = defineContract({
      operations: {
        hello: query({ auth: "public", input: z.object({}), output: z.object({ message: z.string() }) }),
      },
    })`
  )
  await write(
    join(root, "dist", "modules", "greet", "server", "handlers.js"),
    `import { defineHandlers } from ${def9Server}
    import greet from "../index.js"
    export default defineHandlers(greet, { hello: () => ({ message: "from app" }) })`
  )
  const { default: greet } = await import(pathToFileURL(modulePath).href)
  const app = createApp(defineConfig({ modules: [greet] }))
  t.after(() => app.close())
  await app.start()
  assert.deepEqual(await app.modules[0].invoke("hello", {}), {
    kind: "success",
    data: { message: "from app" },
  })
})

test("a module's server loader brings its jobs", async (t) => {
  await useAppRoot(t)
  let runs = 0
  const greet = defineModule({
    id: "greet",
    contract,
    server: async (): Promise<unknown> => ({
      default: defineHandlers(
        greet,
        { hello: () => ({ message: "loaded" }) },
        {
          jobs: {
            nightly: defineJob(greet, {
              schedule: "0 2 * * *",
              run: async () => {
                runs++
              },
            }),
          },
        }
      ),
    }),
  })
  const app = createApp(defineConfig({ modules: [greet] }))
  t.after(() => app.close())
  await app.start()
  await app.jobs.run({ now: new Date("2030-01-01T02:00:00Z") })
  assert.equal(runs, 1)
})

test("a module's server loader brings its defaults for extension points", async (t) => {
  await useAppRoot(t)
  const send = extension({
    description: "Delivers a message",
    input: z.object({ to: z.string() }),
    output: z.object({ via: z.string() }),
  })
  const mail = defineModule({
    id: "mail",
    contract: defineContract({
      extensionPoints: { send },
      operations: {
        hello: query({
          auth: "public",
          input: z.object({}),
          output: z.object({ via: z.string() }),
        }),
      },
    }),
    server: async (): Promise<unknown> => ({ default: mailHandlers }),
  })
  const sender = defineService(mail, {
    setup: ({ use }) => ({ hello: () => use(send)({ to: "ada" }) }),
  })
  const mailHandlers = defineHandlers(
    mail,
    { hello: ({ use }) => use(sender).hello() },
    { extensions: { send: async () => ({ via: "default" }) } }
  )
  for (const [bindings, via] of [
    [undefined, "default"],
    [[bind(send, async () => ({ via: "app" }))], "app"],
  ] as const) {
    const app = createApp(
      defineConfig({ modules: [mail], bindings: bindings && [...bindings] })
    )
    t.after(() => app.close())
    await app.start()
    assert.deepEqual(await app.modules[0].invoke("hello", {}), {
      kind: "success",
      data: { via },
    })
  }
})

test("a loader must return handlers for its own module instance", async (t) => {
  await useAppRoot(t)
  assert.throws(
    // @ts-expect-error A loader must be callable.
    () => defineModule({ id: "greet", contract, server: "./server.js" }),
    ZodError
  )
  const original = defineModule({ id: "greet", contract })
  const lookalike = defineModule({
    id: "greet",
    contract,
    server: async () => ({
      default: defineHandlers(original, {
        hello: () => ({ message: "wrong module" }),
      }),
    }),
  })
  const failing = defineModule({
    id: "broken",
    contract,
    server: () => Promise.reject(new Error("missing build output")),
  })
  for (const [module, cause] of [
    [lookalike, /Expected handlers for module greet/],
    [failing, /missing build output/],
  ] as const) {
    const app = createApp(defineConfig({ modules: [module] }))
    await assert.rejects(app.start(), (error) => {
      assert.ok(error instanceof Error)
      assert.ok(error.cause instanceof Error)
      assert.match(
        error.message,
        new RegExp(`Failed to load handlers for ${module.id}`)
      )
      assert.match(error.cause.message, cause)
      return true
    })
  }
})

test("operations without a handler are listed without starting the app", async (t) => {
  await useAppRoot(t)
  const notes = defineModule({
    id: "notes",
    contract: defineContract({
      operations: {
        ...contract.operations,
        count: query({
          auth: "public",
          input: z.object({}),
          output: z.object({ total: z.number() }),
        }),
        items: resource(defineEntity({ schema: { title: z.string() } }), {
          auth: "public",
          operations: ["list", "get"],
        }),
      },
    }),
    server: async (): Promise<unknown> => ({
      default: defineHandlers(notes, { hello: () => ({ message: "loaded" }) }),
    }),
  })
  const greet = defineModule({ id: "greet", contract })
  const never = () => assert.fail("must not run setup")

  assert.deepEqual(
    await findMissingHandlers(defineConfig({ modules: [notes, greet] })),
    ["notes.count", "notes.items.list", "notes.items.get", "greet.hello"]
  )
  // A hook or a custom entry can supply these, so only startup can tell.
  const supplied = [
    [defineConfig({ modules: [greet], setup: never }), {}],
    [
      defineConfig({ modules: [defineServerModule(greet, { setup: never })] }),
      {},
    ],
    [defineConfig({ modules: [greet] }), { customEntry: true }],
  ] as const
  for (const [config, options] of supplied) {
    assert.deepEqual(await findMissingHandlers(config, options), [])
  }
})
