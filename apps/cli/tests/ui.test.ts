import assert from "node:assert/strict"
import { execFile } from "node:child_process"
import {
  cp,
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
const table = "src/components/def9/blocks/resource-table.tsx"

/** A copy of this CLI as a later version, whose templates changed. */
async function nextRelease(t: TestContext) {
  const repo = await mkdtemp(join(tmpdir(), "def9-next-"))
  t.after(() => rm(repo, { recursive: true, force: true }))
  const next = join(repo, "apps/cli")
  for (const name of ["bin", "dist"])
    await cp(join(root, name), join(next, name), { recursive: true })
  await symlink(join(root, "node_modules"), join(next, "node_modules"), "dir")
  await symlink(
    join(root, "../../node_modules"),
    join(repo, "node_modules"),
    "dir"
  )
  const manifest = JSON.parse(
    await readFile(join(root, "package.json"), "utf8")
  )
  const version = "99.0.0"
  await writeFile(
    join(next, "package.json"),
    JSON.stringify({ ...manifest, version })
  )
  const path = join(next, "dist/registry/resources.json")
  const item = JSON.parse(await readFile(path, "utf8"))
  item.meta.version = version
  for (const file of item.files)
    if (file.target === table) file.content += "// next release\n"
  item.files.push({
    ...item.files[0],
    target: "src/components/def9/blocks/new-block.tsx",
    content: "// new block\n",
  })
  await writeFile(path, JSON.stringify(item))
  return { version, bin: join(next, "bin/def9.mjs") }
}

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

test("updates untouched files to a later release and keeps edited ones", async (t) => {
  const next = await nextRelease(t)
  const { cwd, run } = await fixture(t)
  const update = (action: string) =>
    exec(process.execPath, [next.bin, "ui", action, "resources"], { cwd })
  const read = (path: string) => readFile(join(cwd, path), "utf8")
  await run("add", "resources")
  const before = await read(table)

  // The files need the components of the same release.
  await assert.rejects(update("update"), /Check @def9\/ui compatibility/)
  assert.equal(await read(table), before)
  const manifest = JSON.parse(await read("package.json"))
  manifest.dependencies["@def9/ui"] = next.version
  await writeFile(join(cwd, "package.json"), JSON.stringify(manifest))

  await writeFile(join(cwd, table), before + "// mine\n")
  await assert.rejects(update("update"), /Kept your file/)
  assert.equal(await read(table), before + "// mine\n")
  await assert.rejects(
    read("src/components/def9/blocks/new-block.tsx"),
    /ENOENT/
  )

  await writeFile(join(cwd, table), before)
  assert.match((await update("diff")).stdout, /\+ \/\/ next release/)
  await update("update")
  assert.equal(await read(table), before + "// next release\n")
  assert.equal(
    await read("src/components/def9/blocks/new-block.tsx"),
    "// new block\n"
  )
  const lock = Object.values(JSON.parse(await read(".def9/ui.json")))
  assert.ok(
    lock.every((entry) => (entry as { version: string }).version === "99.0.0")
  )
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
