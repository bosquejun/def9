import assert from "node:assert/strict"
import { execFile } from "node:child_process"
import { mkdir, readFile, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { test } from "node:test"
import { promisify } from "node:util"

import { makeFolder, runApp } from "./support/run-app.ts"

const uuid = /^[0-9a-f-]{36}$/

test("projects on one computer have their own ID and daily report", async (t) => {
  const home = await makeFolder(t)
  const shop = { home, root: await makeFolder(t) }
  const blog = { home, root: await makeFolder(t) }
  const first = await runApp(shop)
  const other = await runApp(blog)
  const again = await runApp(shop)
  assert.deepEqual(first.events, ["app started", "admin used"])
  assert.deepEqual(other.events, ["app started", "admin used"])
  assert.deepEqual(again.events, ["admin used"])
  const [id, otherId, sameId] = [first, other, again].map(
    ({ reports }) => reports[0].id
  )
  assert.match(id, uuid)
  assert.notEqual(id, otherId)
  assert.equal(id, sameId)
})

test("an app with the admin reports under the admin's ID, once it agreed", async (t) => {
  const app = { home: await makeFolder(t), root: await makeFolder(t) }
  assert.deepEqual((await runApp({ ...app, reporter: null })).events, [])
  // The start that went unreported didn't use up the day.
  const agreed = await runApp({ ...app, reporter: "from-database" })
  assert.deepEqual(agreed.events, ["app started", "admin used"])
  assert.equal(agreed.reports[0].id, "from-database")
  const again = await runApp({ ...app, reporter: "from-database" })
  assert.deepEqual(again.events, ["admin used"])
})

test("git ignores the project's ID, but not the rest of .def9", async (t) => {
  const git = promisify(execFile)
  const status = async (cwd: string) =>
    (await git("git", ["status", "--short", "-uall"], { cwd })).stdout
  const home = await makeFolder(t)

  const fresh = await makeFolder(t)
  await git("git", ["init"], { cwd: fresh })
  await runApp({ home, root: fresh })
  assert.equal(await status(fresh), "")

  const root = await makeFolder(t)
  await git("git", ["init"], { cwd: root })
  await mkdir(join(root, ".def9"))
  await writeFile(join(root, ".def9/ui.json"), "{}")
  await writeFile(join(root, ".def9/.gitignore"), "cache")
  await runApp({ home, root })
  await runApp({ home, root })
  assert.equal(
    await readFile(join(root, ".def9/.gitignore"), "utf8"),
    "cache\ntelemetry.json\n"
  )
  assert.equal(await status(root), "?? .def9/.gitignore\n?? .def9/ui.json\n")
})

test("a project folder it can't write to still gets one ID per run", async (t) => {
  const root = await makeFolder(t)
  // A file in the way fails for every user, even root in a container.
  await writeFile(join(root, ".def9"), "")
  const { events, reports } = await runApp({ home: await makeFolder(t), root })
  assert.deepEqual(events, ["app started", "admin used"])
  assert.match(reports[0].id, uuid)
  assert.equal(reports[0].id, reports[1].id)
})
