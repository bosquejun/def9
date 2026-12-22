import assert from "node:assert/strict"
import { execFile } from "node:child_process"
import {
  mkdtemp,
  readFile,
  writeFile,
  rm,
  symlink,
  mkdir,
} from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test, type TestContext } from "node:test"
import { promisify } from "node:util"

const root = join(import.meta.dirname, "..")
const exec = promisify(execFile)
async function fixture(t: TestContext) {
  const cwd = await mkdtemp(join(tmpdir(), "def9-ui-"))
  t.after(() => rm(cwd, { recursive: true, force: true }))
  const { version } = JSON.parse(
    await readFile(join(root, "package.json"), "utf8")
  )
  await writeFile(
    join(cwd, "package.json"),
    JSON.stringify({
      dependencies: {
        "@def9/ui": version,
        react: "^19.0.0",
        "react-dom": "^19.0.0",
      },
    })
  )
  return {
    cwd,
    run: (...args: string[]) =>
      exec(process.execPath, [join(root, "bin/def9.mjs"), "ui", ...args], {
        cwd,
      }),
  }
}

test("copies the template closure, shows edits and refuses to replace them", async (t) => {
  const { cwd, run } = await fixture(t)
  await run("add", "resources")
  await run("add", "resources")
  await run("update", "resources")
  const file = join(cwd, "src/components/def9/blocks/resource-table.tsx")
  assert.match(await readFile(file, "utf8"), /function ResourceTable/)
  await writeFile(file, "// my table\n")
  assert.match((await run("diff", "resources")).stdout, /- \/\/ my table/)
  for (const action of ["add", "update"])
    await assert.rejects(run(action, "resources"), /Kept your file/)
  assert.equal(await readFile(file, "utf8"), "// my table\n")
})

test("checks aliases and rejects writes through symlinks", async (t) => {
  const { cwd, run } = await fixture(t)
  await run("add", "filter-bar", "--ui-alias", "@/components/ui")
  assert.match(
    await readFile(
      join(cwd, "src/components/def9/blocks/filter-bar.tsx"),
      "utf8"
    ),
    /from "@\/components\/ui\/input"/
  )
  await assert.rejects(run("add", "../unknown"))
  await mkdir(join(cwd, "other"))
  await symlink(
    join(cwd, "other"),
    join(cwd, "src/components/def9/templates"),
    "dir"
  )
  await assert.rejects(run("add", "settings"), /link/)
})

test("reports mismatched dependencies before creating files", async (t) => {
  const { cwd, run } = await fixture(t)
  await writeFile(
    join(cwd, "package.json"),
    JSON.stringify({ dependencies: { react: "18" } })
  )
  await assert.rejects(run("add", "settings"), /compatibility/)
  await assert.rejects(readFile(join(cwd, ".def9/ui.json")), /ENOENT/)
})
