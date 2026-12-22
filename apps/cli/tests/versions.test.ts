import assert from "node:assert/strict"
import { execFile } from "node:child_process"
import {
  chmod,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises"
import { tmpdir } from "node:os"
import { delimiter, join } from "node:path"
import { test, type TestContext } from "node:test"
import { fileURLToPath } from "node:url"
import { promisify } from "node:util"

import { inspectVersions } from "../src/versions.ts"
import { addBatchFile } from "./support/terminal.ts"

const exec = promisify(execFile)
const cli = fileURLToPath(new URL("../bin/def9.mjs", import.meta.url))
const { version: own } = JSON.parse(
  await readFile(new URL("../package.json", import.meta.url), "utf8")
)

type Manifest = Record<string, unknown>

/** An app whose node_modules holds the given packages, by folder. */
async function setUp(
  t: TestContext,
  app: Manifest,
  installed: Record<string, Manifest>
) {
  const root = await mkdtemp(join(tmpdir(), "def9 versions "))
  t.after(() => rm(root, { recursive: true, force: true }))
  const project = join(root, "app")
  await mkdir(join(project, "src"), { recursive: true })
  await mkdir(join(project, ".git"))
  const manifest = {
    name: "app",
    type: "module",
    scripts: { "build:source": "node -e 0" },
    ...app,
  }
  await writeFile(
    join(project, "package.json"),
    JSON.stringify(manifest, null, 4)
  )
  for (const [folder, contents] of Object.entries(installed)) {
    const directory = join(project, "node_modules", folder)
    await mkdir(directory, { recursive: true })
    await writeFile(join(directory, "package.json"), JSON.stringify(contents))
  }
  // Answers npm view, and records installs without doing them.
  const bin = join(root, "bin")
  await mkdir(bin)
  const log = join(root, "npm.log")
  await writeFile(
    join(bin, "npm"),
    `#!${process.execPath}
const fs = require("node:fs")
const args = process.argv.slice(2)
fs.appendFileSync(${JSON.stringify(log)}, args.join(" ") + "\\n")
if (args[0] === "view") {
  const released = { latest: "0.3.0", "0.3.0": "0.3.0", "0.1.0": "0.1.0" }[args[1].split("@").at(-1)]
  if (!released) process.exit(1)
  console.log(JSON.stringify(released))
}
if (args[0] === "install" && process.env.FAIL_INSTALL) process.exit(1)
`
  )
  await chmod(join(bin, "npm"), 0o755)
  await addBatchFile(join(bin, "npm"))
  return {
    project,
    packageJson: () => readFile(join(project, "package.json"), "utf8"),
    npm: async () => (await readFile(log, "utf8")).trim().split("\n"),
    run: (args: string[], env: NodeJS.ProcessEnv = {}) =>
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

test("accepts later fixes in a series and finds what doesn't match", async (t) => {
  const matching = await setUp(
    t,
    { dependencies: { "@def9/core": "^0.1.2", "@def9/auth": "^0.1.2" } },
    {
      "@def9/core": { version: "0.1.5" },
      "@def9/auth": {
        version: "0.1.2",
        peerDependencies: { "@def9/core": "^0.1.2" },
      },
    }
  )
  assert.deepEqual((await inspectVersions(matching.project)).problems, [])

  for (const core of ["0.1.1", "0.2.0"]) {
    const app = await setUp(
      t,
      { dependencies: { "@def9/core": core, "@def9/auth": "0.1.2" } },
      {
        "@def9/core": { version: core },
        "@def9/auth": {
          version: "0.1.2",
          peerDependencies: { "@def9/core": "^0.1.2" },
        },
      }
    )
    assert.deepEqual((await inspectVersions(app.project)).problems, [
      `@def9/auth 0.1.2 needs @def9/core ^0.1.2, but ${core} is installed.`,
    ])
  }
})

test("finds a second copy of the core that another author's module brought", async (t) => {
  const app = await setUp(
    t,
    { dependencies: { "@def9/core": "^0.2.0", "their-module": "1.0.0" } },
    {
      "@def9/core": { version: "0.2.0" },
      "their-module": {
        version: "1.0.0",
        dependencies: { "@def9/core": "^0.1.0" },
      },
      "their-module/node_modules/@def9/core": { version: "0.1.0" },
    }
  )
  const { problems } = await inspectVersions(app.project)
  assert.equal(problems.length, 1)
  assert.match(
    problems[0],
    /^@def9\/core is installed 2 times: 0\.2\.0 in .*0\.1\.0 in .*their-module/
  )
})

test("check, build and develop stop before running a mismatched app", async (t) => {
  const app = await setUp(
    t,
    { dependencies: { "@def9/core": "9.0.0" } },
    { "@def9/core": { version: "9.0.0" } }
  )
  for (const command of ["check", "build", "develop"])
    await assert.rejects(app.run([command]), (error: { stderr: string }) => {
      assert.ok(
        error.stderr.includes(
          `This is the ${own} CLI, but @def9/core 9.0.0 is installed.`
        ),
        error.stderr
      )
      assert.match(error.stderr, /Run npx def9 upgrade/)
      return true
    })
})

test("upgrade moves every package at once and keeps how the app pins them", async (t) => {
  const app = await setUp(
    t,
    {
      dependencies: {
        "@def9/auth": "~0.1.0",
        "@def9/ui": "file:../ui",
        "@def9/core": "^0.1.0",
        "their-module": "^0.1.0",
      },
      devDependencies: { "@def9/cli": "0.1.0" },
    },
    { "@def9/core": { version: "0.1.0" }, "@def9/auth": { version: "0.1.1" } }
  )
  const { stdout } = await app.run(["upgrade"])
  assert.match(stdout, /Kept @def9\/ui at file:\.\.\/ui/)
  assert.match(stdout, /def9 migrate/)
  const text = await app.packageJson()
  assert.match(text, /^ {4}"name"/m)
  const { dependencies, devDependencies } = JSON.parse(text)
  assert.deepEqual(dependencies, {
    "@def9/auth": "~0.3.0",
    "@def9/ui": "file:../ui",
    "@def9/core": "^0.3.0",
    "their-module": "^0.1.0",
  })
  assert.deepEqual(devDependencies, { "@def9/cli": "0.3.0" })
  assert.deepEqual(await app.npm(), [
    "view @def9/core@latest version --json",
    "install",
  ])
})

test("upgrade restores package.json and the lockfile when the install fails", async (t) => {
  const app = await setUp(
    t,
    { dependencies: { "@def9/core": "^0.1.0" } },
    { "@def9/core": { version: "0.1.0" } }
  )
  const before = await app.packageJson()
  const lockfile = join(app.project, "package-lock.json")
  const packages = {
    "": {},
    "node_modules/@def9/core": { version: "0.1.0" },
    "node_modules/zod": { version: "4.0.0" },
    "node_modules/zod/node_modules/@def9/http": { version: "0.1.0" },
  }
  const lock = JSON.stringify({ lockfileVersion: 3, packages })
  await writeFile(lockfile, lock)
  await assert.rejects(app.run(["upgrade"], { FAIL_INSTALL: "1" }), {
    stderr: /package\.json and the lockfile are back as they were/,
  })
  assert.equal(await app.packageJson(), before)
  assert.equal(await readFile(lockfile, "utf8"), lock)

  // Only Def9's own entries are unlocked, so nothing else changes version.
  await app.run(["upgrade"])
  assert.deepEqual(JSON.parse(await readFile(lockfile, "utf8")), {
    lockfileVersion: 3,
    packages: { "": {}, "node_modules/zod": { version: "4.0.0" } },
  })
})

test("upgrade does nothing when current, and refuses to go back or guess", async (t) => {
  const app = await setUp(
    t,
    { dependencies: { "@def9/core": "^0.3.0" } },
    { "@def9/core": { version: "0.3.0" } }
  )
  const before = await app.packageJson()
  assert.match((await app.run(["upgrade"])).stdout, /already at 0\.3\.0/)
  await assert.rejects(app.run(["upgrade", "0.1.0"]), {
    stderr: /@def9\/core 0\.3\.0 is newer than 0\.1\.0/,
  })
  await assert.rejects(app.run(["upgrade", "nope"]), {
    stderr: /could not find @def9\/core@nope/,
  })
  await assert.rejects(app.run(["upgrade", "1 || 2"]), {
    stderr: /Give a version/,
  })
  assert.equal(await app.packageJson(), before)
  assert.ok(!(await app.npm()).includes("install"))
})
