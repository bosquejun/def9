import assert from "node:assert/strict"
import { execFile } from "node:child_process"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { test, type TestContext } from "node:test"
import { fileURLToPath } from "node:url"
import { promisify } from "node:util"

const exec = promisify(execFile)
const cli = fileURLToPath(new URL("../bin/def9.mjs", import.meta.url))

test("inspection compiles current contracts, isolates JSON and never starts the app", async (t) => {
  const cwd = await mkdtemp(join(import.meta.dirname, "inspect-"))
  t.after(() => rm(cwd, { recursive: true, force: true }))
  await mkdir(join(cwd, "src"))
  await writeFile(
    join(cwd, "package.json"),
    JSON.stringify({
      type: "module",
      scripts: { "build:source": "node build.js" },
    })
  )
  await writeFile(
    join(cwd, "build.js"),
    `
    import {mkdirSync,copyFileSync} from "node:fs"
    mkdirSync("dist",{recursive:true})
    copyFileSync("src/def9.config.js","dist/def9.config.js")
    console.log("compiled")
  `
  )
  const source = join(cwd, "src/def9.config.js")
  await writeFile(
    source,
    `
    import {defineConfig} from "@def9/core"
    import auth from "@def9/auth"
    console.log("loading app")
    export default defineConfig({
      modules:[auth()],
      setup(){throw new Error("must not run setup")}
    })
  `
  )
  const run = (command: string) =>
    exec(process.execPath, [cli, command], { cwd })
  const { stdout, stderr } = await run("describe")
  assert.match(stderr, /loading app/)
  const report = JSON.parse(stdout)
  assert.equal(report.version, 1)
  assert.equal(report.modules[0].id, "auth")
  assert.equal("options" in report.modules[0], false)
  assert.ok(
    report.modules[0].operations.some(
      (op: { name: string }) => op.name === "signIn"
    )
  )
  assert.match((await run("check")).stdout, /Configuration valid/)
  await writeFile(source, 'export default {modules: "invalid"}')
  for (const command of ["check", "describe"]) {
    await assert.rejects(run(command), { code: 1, stdout: "" })
  }
})

/**
 * An app with the module, or the list of modules, that `module` exports by
 * default. Its source is copied to `dist` as its build.
 */
async function appWith(t: TestContext, module: string) {
  const cwd = await mkdtemp(join(import.meta.dirname, "inspect-"))
  t.after(() => rm(cwd, { recursive: true, force: true }))
  await mkdir(join(cwd, "src"))
  const write = (path: string, text: string) => writeFile(join(cwd, path), text)
  await write(
    "package.json",
    JSON.stringify({
      type: "module",
      scripts: { "build:source": "node build.js" },
    })
  )
  await write(
    "build.js",
    `import {cpSync} from "node:fs"
    cpSync("src","dist",{recursive:true})`
  )
  await write(
    "src/def9.config.js",
    `
    import {defineConfig} from "@def9/core"
    import module from "./module.js"
    export default defineConfig({modules:[module].flat()})
  `
  )
  await write("src/module.js", module)
  return {
    module: (text: string) => write("src/module.js", text),
    handlers: (text: string) => write("src/handlers.js", text),
    run: (command: string) => exec(process.execPath, [cli, command], { cwd }),
  }
}

test("check and build name every operation without a handler", async (t) => {
  const app = await appWith(
    t,
    `
    import {defineContract,defineModule,query} from "@def9/core"
    import {z} from "zod"
    const operation = query({auth:"public",input:z.object({}),output:z.object({})})
    export default defineModule({
      id:"notes",
      contract:defineContract({operations:{list:operation,count:operation}}),
      server:() => import("./handlers.js"),
    })
  `
  )
  const handlers = (names: string[]) =>
    app.handlers(`
      import {defineHandlers} from "@def9/core/server"
      import notes from "./module.js"
      export default defineHandlers(notes,{${names.map((name) => `${name}:() => ({})`).join()}})
    `)

  await handlers([])
  for (const command of ["check", "build"]) {
    await assert.rejects(app.run(command), {
      code: 1,
      stderr:
        /Missing handler for notes\.list\nMissing handler for notes\.count\n/,
    })
  }
  // The contract is still worth reading while its handlers are unfinished.
  assert.equal(JSON.parse((await app.run("describe")).stdout).modules.length, 1)

  await handlers(["list", "count"])
  assert.match((await app.run("check")).stdout, /Configuration valid/)
  await app.run("build")
})

test("check and build refuse a resource that could never create a record", async (t) => {
  const app = await appWith(
    t,
    `
    import {defineContract,defineEntity,defineModule,resource} from "@def9/core"
    import {z} from "zod"
    const Room = defineEntity({schema:{name:z.string()}})
    export default defineModule({
      id:"rooms",
      contract:defineContract({
        entity:Room,
        operations:{items:resource(Room,{auth:"public"})},
      }),
      server:() => import("./handlers.js"),
    })
  `
  )
  const hostNotes = (column: string) =>
    app.handlers(`
      import {defineHandlers,defineModel} from "@def9/core/server"
      import {z} from "zod"
      import rooms from "./module.js"
      const model = defineModel(rooms,{columns:{hostNotes:${column}}})
      export default defineHandlers(rooms,{items:{model}})
    `)

  await hostNotes("z.string().nullable()")
  for (const command of ["check", "build"]) {
    await assert.rejects(app.run(command), {
      code: 1,
      stderr:
        /Nothing sets the hostNotes column of the model for rooms\.items.*Add a default/,
    })
  }

  await hostNotes("z.string().nullable().default(null)")
  assert.match((await app.run("check")).stdout, /Configuration valid/)
  await app.run("build")
})

test("check and build refuse a resource with nowhere to store its owner", async (t) => {
  const app = await appWith(
    t,
    `
    import {defineContract,defineEntity,defineModule,resource} from "@def9/core"
    import {defineServerModule} from "@def9/core/server"
    import {z} from "zod"
    const Link = defineEntity({schema:{url:z.string()}})
    const Signed = defineEntity({schema:{url:z.string(),ownerId:z.string()}})
    export const links = defineModule({
      id:"links",
      contract:defineContract({
        entity:Link,
        operations:{
          own:resource(Link,{ownedBy:"ownerId"}),
          signed:resource(Signed,{ownedBy:"ownerId"}),
        },
      }),
      server:() => import("./handlers.js"),
    })
    export default defineServerModule(links,{
      auth:{resolve:() => null,hasPermission:() => false},
    })
  `
  )
  const columns = (columns: string) =>
    app.handlers(`
      import {defineHandlers,defineModel} from "@def9/core/server"
      import {z} from "zod"
      import {links} from "./module.js"
      const own = defineModel(links,{columns:${columns}})
      const signed = defineModel(links,{columns:{ownerId:z.string()}})
      export default defineHandlers(links,{own:{model:own},signed:{model:signed}})
    `)

  await columns("{}")
  for (const command of ["check", "build"]) {
    await assert.rejects(app.run(command), {
      code: 1,
      stderr:
        /The model for links\.own has no ownerId column.*Add the column to the model/,
    })
  }
  // The contract holds both resources, whatever the model has.
  const [module] = JSON.parse((await app.run("describe")).stdout).modules
  const described = (name: string) =>
    module.operations
      .filter((op: { name: string }) => op.name.startsWith(`${name}.`))
      .map((op: { name: string }) => op.name.slice(name.length + 1))
  assert.deepEqual(described("own"), [
    "list",
    "get",
    "getMany",
    "create",
    "update",
    "remove",
  ])
  assert.deepEqual(described("signed"), described("own"))

  await columns("{ownerId:z.string()}")
  assert.match((await app.run("check")).stdout, /Configuration valid/)
  await app.run("build")
})

test("describe and check know what an extension adds, and what the app turned off", async (t) => {
  const modules = (...entries: string[]) => `
    import {before,defineContract,defineModule,mutation} from "@def9/core"
    import {defineHandlers} from "@def9/core/server"
    import {z} from "zod"
    const book = mutation({auth:"public",input:z.object({}),output:z.object({})})
    export const seats = defineModule({
      id:"seats",
      contract:defineContract({operations:{book}}),
      server:async () => ({default:defineHandlers(seats,{book:() => ({})})}),
    })
    export const quota = defineModule({
      id:"quota",
      contract:defineContract({operations:{}}),
      adds:{seatLimit:before(seats,"book")},
      needs:[seats],
      server:() => import("./handlers.js"),
    })
    export default [${entries.join()}]
  `
  const app = await appWith(t, modules("quota()", "seats()"))
  const handlers = (adds: string) =>
    app.handlers(`
      import {defineHandlers} from "@def9/core/server"
      import {quota} from "./module.js"
      export default defineHandlers(quota,{},${adds})
    `)
  const described = async () => {
    const { modules } = JSON.parse((await app.run("describe")).stdout)
    return modules.map(
      ({ id, needs, adds }: Record<"id" | "needs" | "adds", unknown>) => ({
        id,
        needs,
        adds,
      })
    )
  }
  const seats = { id: "seats", needs: [], adds: [] }
  const quota = (enabled: boolean) => ({
    id: "quota",
    needs: ["seats"],
    adds: [
      { name: "seatLimit", kind: "before", target: "seats.book", enabled },
    ],
  })

  await handlers("{}")
  assert.deepEqual(await described(), [quota(true), seats])
  await assert.rejects(app.run("check"), {
    code: 1,
    stderr: /Missing handler for quota\.adds\.seatLimit\n/,
  })
  await handlers("{adds:{seatLimit(){}}}")
  assert.match((await app.run("check")).stdout, /Configuration valid/)

  // Turning it off also gets an app past an extension whose code is missing.
  await handlers("{}")
  await app.module(modules("seats()", "{...quota(),adds:{seatLimit:false}}"))
  assert.deepEqual(await described(), [seats, quota(false)])
  assert.match((await app.run("check")).stdout, /Configuration valid/)

  await app.module(modules("quota()"))
  await assert.rejects(app.run("check"), {
    code: 1,
    stderr:
      /Module quota adds seatLimit to module seats, which isn't installed/,
  })
})
