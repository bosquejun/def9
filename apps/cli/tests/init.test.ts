import assert from "node:assert/strict"
import { execFile, spawn } from "node:child_process"
import {
  chmod,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises"
import { tmpdir } from "node:os"
import { delimiter, dirname, join } from "node:path"
import { test, type TestContext } from "node:test"
import { fileURLToPath } from "node:url"
import { promisify } from "node:util"

const exec = promisify(execFile)
const cli = fileURLToPath(new URL("../bin/def9.mjs", import.meta.url))
const modules = fileURLToPath(new URL("../node_modules", import.meta.url))
const rootBin = fileURLToPath(
  new URL("../../../node_modules/.bin", import.meta.url)
)

/** A project whose package managers record what they were asked to install. */
async function setUp(t: TestContext, packageJson: object) {
  const root = await mkdtemp(join(tmpdir(), "def9 init "))
  t.after(() => rm(root, { recursive: true, force: true }))
  const project = join(root, "project")
  const bin = join(root, "bin")
  const log = join(root, "installs.log")
  await mkdir(join(project, ".git"), { recursive: true })
  await mkdir(bin)
  for (const manager of ["npm", "pnpm", "yarn", "bun"]) {
    await writeFile(
      join(bin, manager),
      `#!${process.execPath}
const fs = require("node:fs")
const [command, ...args] = process.argv.slice(2)
fs.appendFileSync(${JSON.stringify(log)}, ["${manager}", command, ...args].join(" ") + "\\n")
if (process.env.FAIL_INSTALL) process.exit(1)
const manifest = JSON.parse(fs.readFileSync("package.json", "utf8"))
const key = args.includes("-D") ? "devDependencies" : "dependencies"
for (const spec of args.filter((arg) => arg !== "-D")) {
  const at = spec.lastIndexOf("@")
  manifest[key] = { ...manifest[key], [spec.slice(0, at)]: spec.slice(at + 1) }
}
fs.writeFileSync("package.json", JSON.stringify(manifest, null, 2) + "\\n")
`
    )
    await chmod(join(bin, manager), 0o755)
  }
  const path = (name: string) => join(project, name)
  await writeFile(path("package.json"), JSON.stringify(packageJson, null, 2))
  return {
    project,
    path,
    read: (name: string) => readFile(path(name), "utf8"),
    installs: async () =>
      (await readFile(log, "utf8").catch(() => "")).split("\n").filter(Boolean),
    run: (env: NodeJS.ProcessEnv = {}, args = ["init"]) =>
      exec(process.execPath, [cli, ...args], {
        cwd: project,
        env: {
          ...process.env,
          npm_config_user_agent: undefined,
          PATH: `${bin}${delimiter}${process.env.PATH}`,
          ...env,
        },
      }),
  }
}

test("init adds a config that compiles and starts the auth module", async (t) => {
  const app = await setUp(t, { name: "app", type: "module" })
  const { stdout } = await app.run()
  assert.match(stdout, /Start the API with npm run dev/)
  const installs = await app.installs()
  assert.equal(installs.length, 2)
  assert.match(installs[0], /^npm install @def9\/auth@\S+ @def9\/core@/)
  assert.match(installs[1], /^npm install -D @def9\/cli@/)

  await symlink(modules, app.path("node_modules"))
  const env = {
    ...process.env,
    PATH: `${rootBin}${delimiter}${process.env.PATH}`,
    DEF9_PORT: "0",
    DEF9_AUTH_SETUP_TOKEN: undefined,
    NODE_ENV: undefined,
  }
  await exec(process.execPath, [cli, "build"], { cwd: app.project, env })
  const server = spawn(process.execPath, ["dist/server.js"], {
    cwd: app.project,
    env,
  })
  const closed = new Promise<number | null>((done) =>
    server.once("close", done)
  )
  t.after(async () => {
    server.kill()
    await closed
  })
  let output = ""
  const address = await new Promise<string>((done, fail) => {
    const read = (chunk: Buffer) => {
      output += chunk
      const match = /listening at (http:\/\/[\w.:]+)/.exec(output)
      if (match) done(match[1])
    }
    server.stdout.on("data", read)
    server.stderr.on("data", read)
    server.once("close", () => fail(new Error(output)))
  })
  const response = await fetch(`${address}/api/v1/auth/session`)
  assert.equal(response.status, 401)
  assert.match(await response.text(), /"code":"UNAUTHENTICATED"/)
  assert.equal((await fetch(`${address}/api/health`)).status, 200)

  // Platforms stop an app with SIGTERM, and count another exit code as a crash.
  server.kill("SIGTERM")
  assert.equal(await closed, 0)
})

test("running init again changes nothing", async (t) => {
  const app = await setUp(t, { name: "app", type: "module" })
  await app.run()
  const edited = `// mine\n${await app.read("src/def9.config.ts")}`
  await writeFile(app.path("src/def9.config.ts"), edited)
  const files = ["package.json", "tsconfig.json", ".gitignore"]
  const before = await Promise.all(files.map(app.read))
  const { stdout } = await app.run()
  assert.match(stdout, /Kept src\/def9\.config\.ts/)
  assert.equal(await app.read("src/def9.config.ts"), edited)
  assert.deepEqual(await Promise.all(files.map(app.read)), before)
  assert.equal((await app.installs()).length, 2)
  await assert.rejects(app.read("tsconfig.def9.json"), { code: "ENOENT" })
})

test("init fits into a project that has its own scripts, tsconfig and config", async (t) => {
  const app = await setUp(t, {
    name: "app",
    type: "module",
    scripts: { build: "vite build" },
    dependencies: { "@def9/core": "0.0.1" },
  })
  await mkdir(dirname(app.path("src/def9.config.ts")))
  await writeFile(app.path("src/def9.config.ts"), "export default {}\n")
  await writeFile(app.path("tsconfig.json"), "{}\n")
  await writeFile(app.path(".gitignore"), "/node_modules/\n.env*\ndist")
  await writeFile(app.path("pnpm-lock.yaml"), "")
  const { stdout } = await app.run()
  assert.match(stdout, /doesn't install auth.*auth\(\) in modules/)
  assert.match(stdout, /Kept your build script/)
  const [runtime] = await app.installs()
  assert.match(runtime, /^pnpm add @def9\/auth@\S+$/)
  assert.equal(await app.read("src/def9.config.ts"), "export default {}\n")
  assert.equal(await app.read("tsconfig.json"), "{}\n")
  assert.equal(
    await app.read(".gitignore"),
    "/node_modules/\n.env*\ndist\n.data\n"
  )
  const manifest = JSON.parse(await app.read("package.json"))
  assert.deepEqual(Object.keys(manifest), [
    "name",
    "type",
    "scripts",
    "dependencies",
    "devDependencies",
  ])
  const { scripts } = manifest
  assert.equal(scripts.build, "vite build")
  assert.equal(scripts["build:source"], "tsc -p tsconfig.def9.json")
})

test("init stops before writing anything when it can't finish", async (t) => {
  const commonjs = await setUp(t, { name: "app" })
  await assert.rejects(commonjs.run(), { code: 1, stderr: /"type": "module"/ })
  assert.deepEqual(await commonjs.installs(), [])

  const failing = await setUp(t, {
    name: "app",
    type: "module",
    packageManager: "yarn@4.0.0",
  })
  await assert.rejects(failing.run({ FAIL_INSTALL: "1" }), {
    code: 1,
    stderr: /yarn could not install the packages/,
  })
  for (const file of ["src/def9.config.ts", "tsconfig.json", ".gitignore"]) {
    await assert.rejects(failing.read(file), { code: "ENOENT" })
  }
  // Nothing is half done, so the next run completes.
  await failing.run()
  assert.match(
    await failing.read("src/def9.config.ts"),
    /modules: \[auth\(\)\]/
  )
})

test("create initializes a fresh directory and refuses to reuse it", async (t) => {
  const app = await setUp(t, { type: "module" })
  await app.run({}, ["create", "board"])
  assert.equal(JSON.parse(await app.read("board/package.json")).name, "board")
  assert.match(
    await app.read("board/src/def9.config.ts"),
    /modules: \[auth\(\)\]/
  )
  await assert.rejects(app.run({}, ["create", "board"]), { code: 1 })
  assert.equal((await app.installs()).length, 2)
})

test("add installs once, preserves customized calls and leaves dynamic configs alone", async (t) => {
  const app = await setUp(t, { type: "module" })
  await app.run()
  const path = "src/def9.config.ts"
  const initial = await app.read(path)
  await assert.rejects(app.run({ FAIL_INSTALL: "1" }, ["add", "admin"]), {
    code: 1,
  })
  assert.equal(await app.read(path), initial)
  await app.run({}, ["add", "organizations"])
  const registered = await app.read(path)
  assert.match(registered, /import organizations from "@def9\/organizations"/)
  assert.match(registered, /modules: \[auth\(\), organizations\(\)\]/)
  const custom = registered
    .replace("import organizations", "import teams")
    .replace("organizations()", "teams({ allowCreate: false })")
  await writeFile(app.path(path), custom)
  const before = await app.installs()
  await app.run({}, ["add", "@def9/organizations"])
  assert.equal(await app.read(path), custom)
  const dynamic = initial.replace("[auth()]", "getModules()")
  await writeFile(app.path(path), dynamic)
  await assert.rejects(app.run({}, ["add", "admin"]), { code: 1 })
  assert.equal(await app.read(path), dynamic)
  const incomplete = initial.slice(0, initial.lastIndexOf("]"))
  await writeFile(app.path(path), incomplete)
  await assert.rejects(app.run({}, ["add", "admin"]), {
    code: 1,
    stderr: /syntax errors/,
  })
  assert.equal(await app.read(path), incomplete)
  assert.deepEqual(await app.installs(), before)
})
