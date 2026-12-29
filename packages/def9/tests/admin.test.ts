import assert from "node:assert/strict"
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises"
import { createRequire } from "node:module"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test, type TestContext } from "node:test"
import { pathToFileURL } from "node:url"

import { defineConfig, defineContract, defineModule, query } from "@def9/core"
import { buildAdmin, defineAdminApp, type AdminEntry } from "@def9/core/server"
import { z } from "zod"

// Def9 finds admin files with a hook that only Node has.
const needsNode = { skip: "Bun" in globalThis }

const contract = defineContract({
  operations: {
    ping: query({
      auth: "public",
      input: z.object({}),
      output: z.object({ ok: z.boolean() }),
    }),
  },
})

/** An admin module that records what it was asked to build. */
function recordingAdmin(id = "admin", path = "/admin") {
  const builds: {
    entries: readonly AdminEntry[]
    outDir: string
    tenants: boolean
  }[] = []
  const module = defineModule({
    id,
    contract,
    adminApp: async (): Promise<unknown> => ({
      default: defineAdminApp(module, {
        path: () => path,
        build: async ({ entries, outDir, tenants }) =>
          void builds.push({ entries, outDir, tenants }),
        develop: async () => ({ url: path, close: async () => {} }),
      }),
    }),
  })
  return { module, builds }
}

/** An app folder with a module written as `def9 build` would compile it. */
async function appFolder(t: TestContext) {
  const root = await realpath(await mkdtemp(join(tmpdir(), "def9 admin ")))
  t.after(() => rm(root, { recursive: true, force: true }))
  const write = async (path: string, text: string) => {
    await mkdir(join(root, path, ".."), { recursive: true })
    await writeFile(join(root, path), text)
  }
  await write("package.json", '{"type":"module"}')
  return { root, write }
}

async function loaderOf(root: string, path: string) {
  const file = pathToFileURL(join(root, path)).href
  const { default: load } = (await import(file)) as {
    default: () => Promise<unknown>
  }
  return load
}

test(
  "the build finds each module's screens without running them",
  needsNode,
  async (t) => {
    const { root, write } = await appFolder(t)
    await write(
      "dist/modules/notes/index.js",
      'export default () => import("./admin/index.js")'
    )
    await write(
      "dist/modules/notes/admin/index.js",
      'document.title = "ran in the server"'
    )
    await write("src/modules/notes/admin/index.tsx", "")
    await write(
      "node_modules/tags/index.js",
      'export default () => import("./admin.js")'
    )
    await write("node_modules/tags/admin.js", "window.close()")

    const { module: admin, builds } = recordingAdmin()
    const notes = defineModule({
      id: "notes",
      contract,
      admin: await loaderOf(root, "dist/modules/notes/index.js"),
    })
    const tags = defineModule({
      id: "tags",
      contract,
      admin: await loaderOf(root, "node_modules/tags/index.js"),
    })
    const hidden = defineModule({ id: "hidden", contract, admin: notes.admin })
    const headless = defineModule({ id: "headless", contract })
    const config = defineConfig({
      modules: [
        notes(),
        tags(),
        headless(),
        { ...hidden(), admin: false },
        admin(),
      ],
    })

    assert.equal(await buildAdmin(config, root), "/admin")
    assert.deepEqual(builds, [
      {
        entries: [
          // The app's own files come from src, and installed ones as shipped.
          {
            id: "notes",
            file: join(root, "src/modules/notes/admin/index.tsx"),
          },
          { id: "tags", file: join(root, "node_modules/tags/admin.js") },
        ],
        outDir: join(root, "dist", "admin-app"),
        tenants: false,
      },
    ])
  }
)

test(
  "the build knows when a page can belong to a tenant",
  needsNode,
  async (t) => {
    const { root, write } = await appFolder(t)
    await write("auth.js", 'export default () => import("./auth-admin.js")')
    await write("auth-admin.js", "")
    const { module: admin, builds } = recordingAdmin()
    const auth = defineModule({
      id: "auth",
      contract,
      authProvider: async () => ({}),
      admin: await loaderOf(root, "auth.js"),
    })
    const organizations = defineModule({
      id: "organizations",
      contract,
      tenantProvider: async () => ({}),
    })
    // Its settings, such as leaving its screens out, don't change that.
    const config = defineConfig({
      modules: [auth(), { ...organizations(), admin: false }, admin()],
    })
    await buildAdmin(config, root)
    assert.deepEqual(
      builds.map(({ tenants }) => tenants),
      [true]
    )
  }
)

test(
  "a loader that imports no file is refused by name",
  needsNode,
  async (t) => {
    const { root, write } = await appFolder(t)
    await write("missing.js", 'export default () => import("./nowhere.js")')
    const build = (admin: () => Promise<unknown>) => {
      const notes = defineModule({ id: "notes", contract, admin })
      const config = defineConfig({
        modules: [notes(), recordingAdmin().module()],
      })
      return buildAdmin(config, root)
    }
    await assert.rejects(
      build(async () => ({ default: {} })),
      /admin loader of module notes must import a file/
    )
    await assert.rejects(
      build(await loaderOf(root, "missing.js")),
      /Could not find the admin screens of module notes/
    )
  }
)

test("an admin nobody could sign in to doesn't build", needsNode, async (t) => {
  const { root } = await appFolder(t)
  const auth = defineModule({
    id: "auth",
    contract,
    authProvider: async () => ({}),
  })
  const config = defineConfig({
    modules: [auth(), recordingAdmin().module()],
  })
  await assert.rejects(buildAdmin(config, root), /Nobody could sign in/)
})

test(
  "other code loads its own files while the admin's are looked up",
  needsNode,
  async (t) => {
    const { root, write } = await appFolder(t)
    await write("dist/screens.js", 'throw new Error("screens ran")')
    await write("required.cjs", "module.exports = 'required'")
    await write("imported.js", "export default 'imported'")
    const file = pathToFileURL(join(root, "dist/screens.js")).href
    let start = () => {}
    let release = () => {}
    const started = new Promise<void>((resolve) => (start = resolve))
    const loaded = new Promise<void>((resolve) => (release = resolve))
    const slow = defineModule({
      id: "slow",
      contract,
      admin: async (): Promise<unknown> => {
        start()
        await loaded
        return import(file)
      },
    })
    const { module, builds } = recordingAdmin()
    const building = buildAdmin(
      defineConfig({ modules: [slow(), module()] }),
      root
    )
    await started
    // As next dev does, which runs in the same process.
    const required: unknown = createRequire(join(root, "app.js"))(
      "./required.cjs"
    )
    const imported = (await import(
      pathToFileURL(join(root, "imported.js")).href
    )) as { default?: unknown }
    release()
    await building
    assert.equal(required, "required")
    assert.equal(imported.default, "imported")
    assert.match(builds[0]?.entries[0]?.file ?? "", /screens\.js$/)
  }
)

test("an app without an admin module builds nothing", async (t) => {
  const { root } = await appFolder(t)
  const notes = defineModule({
    id: "notes",
    contract,
    admin: () => assert.fail("a headless app never looks at admin screens"),
  })
  assert.equal(
    await buildAdmin(defineConfig({ modules: [notes()] }), root),
    undefined
  )
})

test("config rejects two admins, and the admin can't cover the API", async () => {
  const [one, two] = [recordingAdmin("one"), recordingAdmin("two")]
  assert.throws(
    () => defineConfig({ modules: [one.module(), two.module()] }),
    /Modules one and two both provide an admin app/
  )
  for (const path of ["/api", "/api/admin", "/", "admin", "/a/../b"]) {
    const { module } = recordingAdmin("admin", path)
    await assert.rejects(
      buildAdmin(defineConfig({ modules: [module()] })),
      /Failed to load the admin app of admin/,
      path
    )
  }
})

test("a build doesn't need the app's secrets, but the app does", async (t) => {
  const { defineEnv } = await import("@def9/core")
  const env = defineEnv({
    TEST_ADMIN_SECRET: z.string(),
    TEST_ADMIN_LEVEL: z.enum(["low", "high"]).optional(),
  })
  const define = () => defineConfig({ env, modules: [] })
  t.after(() => {
    delete process.env.DEF9_CLI_BUILDING
    delete process.env.TEST_ADMIN_LEVEL
  })
  assert.throws(define, /TEST_ADMIN_SECRET/)
  process.env.DEF9_CLI_BUILDING = "1"
  define()
  // A wrong value is still a mistake worth hearing about early.
  process.env.TEST_ADMIN_LEVEL = "medium"
  assert.throws(define, /TEST_ADMIN_LEVEL/)
})
