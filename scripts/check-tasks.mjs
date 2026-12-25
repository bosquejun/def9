// Write, compile and exercise the task list that the site's Concepts and
// Guides pages build, in the packed app.
import assert from "node:assert/strict"
import {
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs"
import { dirname, join } from "node:path"

import { codeBlocks, pageFiles } from "./docs-pages.mjs"

const concepts = ["contracts", "modules", "models", "handlers", "permissions"]
const guides = [
  "client/configuration",
  "client/tanstack-query",
  "client/react",
  "admin/screens",
  "ui/task-editor",
  "jobs-and-events",
  "events",
  "caching",
  "deploy",
  "backup",
  "cli/build",
]
const config = "src/def9.config.ts"

/** The admin serves its own favicon, so these images load. */
export const brand = {
  title: "Studio",
  branding: {
    logo: "/admin/favicon.svg",
    favicon: "/brand/mark.svg",
    colors: { primary: "#0f766e", foreground: "#ffffff" },
  },
}

function writePages(root, pages) {
  const written = new Set()
  for (const page of pages)
    for (const [file, source] of pageFiles(page)) {
      if (!file.startsWith("src/")) continue
      assert.ok(!written.has(file), `Two pages of one group show ${file}`)
      written.add(file)
      mkdirSync(dirname(join(root, file)), { recursive: true })
      writeFileSync(join(root, file), source)
    }
}

/** Adds the route that the task editor page shows without its whole file. */
export function overrideDetail(adminIndex) {
  const { code } = codeBlocks("ui/task-editor").find(({ code }) =>
    code.startsWith("pages: {")
  )
  const source = readFileSync(adminIndex, "utf8")
  const overridden = source.replace(/pages: \{[^}]*\},/, code.trim())
  assert.notEqual(overridden, source)
  writeFileSync(adminIndex, overridden)
}

/**
 * Follows the pages in a folder of its own. `command` runs the CLI there and
 * `node` runs Node.
 */
export function followConcepts(root, tsconfig, { command, node }) {
  mkdirSync(root)
  const write = (file, value) =>
    writeFileSync(join(root, file), JSON.stringify(value, null, 2))
  write("package.json", {
    name: "tasks",
    type: "module",
    private: true,
    scripts: { "build:source": "tsc -p tsconfig.json" },
  })
  write("tsconfig.json", tsconfig)

  writePages(root, concepts)
  command("check")
  const operations = JSON.parse(command("describe"))
    .modules.find(({ id }) => id === "tasks")
    .operations.map(({ name }) => name)
  for (const name of ["items.getMany", "listByStatus", "complete"])
    assert.ok(operations.includes(name), name)

  // The models page shows a migration written by hand. Def9 must find nothing
  // to add to it, and must write one itself once the app owns the tables.
  const shown = readFileSync(join(root, config), "utf8")
  const owned = shown.replace(
    "tasks({ keepDoneDays: 90 })",
    '{ ...tasks(), migrations: "app" }'
  )
  assert.notEqual(owned, shown)
  writeFileSync(join(root, config), owned)
  mkdirSync(join(root, "migrations"))
  const byHand = pageFiles("models").get(
    "src/modules/tasks/server/migrations.ts"
  )
  writeFileSync(
    join(root, "migrations/0001_init.ts"),
    byHand.replace("export default migrations", "") +
      'export default migrations["0001_init"]!\n'
  )
  assert.match(command("migrate", "new", "none"), /No changes to write/)
  renameSync(join(root, "migrations"), join(root, "by-hand"))
  assert.match(command("migrate", "new", "init"), /Wrote /)
  assert.deepEqual(readdirSync(join(root, "migrations")), ["0001_init.ts"])
  renameSync(join(root, "migrations"), join(root, "generated"))

  // The admin guide asks the reader for these compiler options.
  tsconfig.compilerOptions.jsx = "react-jsx"
  tsconfig.compilerOptions.lib = ["ES2022", "DOM", "DOM.Iterable"]
  write("tsconfig.json", tsconfig)
  writePages(root, guides)
  const listening = readFileSync(join(root, config), "utf8")
  writeFileSync(
    join(root, config),
    `import admin from "@def9/admin"\n` +
      listening.replace(
        "[auth(), tasks()]",
        `[auth(), tasks(), admin(${JSON.stringify(brand)})]`
      )
  )
  const adminIndex = join(root, "src/modules/tasks/admin/index.ts")
  overrideDetail(adminIndex)
  const before = readFileSync(adminIndex, "utf8")
  command("ui", "generate", "tasks", "--page", "list")
  assert.equal(readFileSync(adminIndex, "utf8"), before)
  command("ui", "eject", "tasks", "--page", "list")
  const routes = readFileSync(adminIndex, "utf8")
  assert.match(routes, /items-list\.tsx/)
  assert.doesNotMatch(routes, /items-(detail|create)\.tsx/)
  assert.match(command("ui", "check"), /Screen contracts match/)
  // The copied screen is the app's to edit. The browser check looks for this.
  const list = join(root, "src/modules/tasks/admin/items-list.tsx")
  const copied = readFileSync(list, "utf8")
  const edited = copied.replace(/New record(?=\s*<\/Button>)/, "New task")
  assert.notEqual(edited, copied)
  writeFileSync(list, edited)
  // A later change to the contract must name what the copied screen missed.
  const contract = join(root, "src/modules/tasks/contract.ts")
  const original = readFileSync(contract, "utf8")
  const drifted = original.replace(".max(200)", ".max(100)")
  assert.notEqual(drifted, original)
  writeFileSync(contract, drifted)
  assert.throws(
    () => command("ui", "check"),
    /tasks\/items list: changed create\.title/
  )
  writeFileSync(contract, original)
  assert.match(command("ui", "check"), /Screen contracts match/)
  command("build")
  const assets = readdirSync(join(root, "dist/admin-app"), { recursive: true })
  assert.ok(assets.some((file) => file.endsWith(".js")))

  assert.match(node("dist/migrate.js"), /Applied tasks\/0001_init/)
  assert.equal(node("dist/migrate.js"), "")
  assert.match(command("migrate", "status"), /matches its migrations/)
  node("--input-type=module", "--eval", `await (${exerciseTasks})()`)
  assert.match(node("dist/backup.js", "tasks.sqlite", "copy.sqlite"), /Saved/)
  assert.throws(() => node("dist/backup.js", "tasks.sqlite", "copy.sqlite"))
}

// Runs as a Node module inside the app, so it can't use this file's imports.
async function exerciseTasks() {
  const { default: assert } = await import("node:assert/strict")
  const { defineConfig, defineLogger } = await import("@def9/core")
  const { createApp } = await import("@def9/core/server")
  const { default: config } = await import("./dist/def9.config.js")
  const { default: tasks } = await import("./dist/modules/tasks/index.js")
  const messages = []
  const logger = defineLogger({
    write: ({ message }) => void messages.push(message),
  })
  const { framework: _, ...settings } = config
  const app = createApp(defineConfig({ ...settings, logger }))
  await app.start()
  try {
    const api = app.api(tasks)
    const ada = api.as({ id: "usr_ada" })
    const ben = api.as({ id: "usr_ben" })
    const { data: task } = await ada.items.create({ title: "Water the plants" })
    assert.equal(task.status, "open")
    assert.equal(task.ownerId, "usr_ada")
    await assert.rejects(ada.items.create({ title: "" }), /./)
    assert.deepEqual((await ben.items.list({})).data, [])
    await assert.rejects(ben.items.get({ id: task.id }), { code: "NOT_FOUND" })
    await assert.rejects(ben.complete({ id: task.id }), {
      code: "TASK_NOT_FOUND",
    })
    await assert.rejects(ben.removeDone({}), { code: "FORBIDDEN" })

    assert.equal((await ada.complete({ id: task.id })).data.status, "done")
    await assert.rejects(ada.complete({ id: task.id }), {
      code: "ALREADY_DONE",
    })
    const done = await ada.listByStatus({ status: "done" })
    assert.deepEqual(
      done.data.map(({ id }) => id),
      [task.id]
    )
    assert.equal(done.meta.pagination.nextCursor, null)

    const system = api.asSystem("check")
    assert.equal((await system.items.list({})).data.length, 1)
    assert.deepEqual((await system.removeDone({})).data, { removed: 0 })
    await app.jobs.run()
    assert.ok(messages.includes("A task was completed"))
    const night = new Date()
    night.setUTCDate(night.getUTCDate() + 1)
    night.setUTCHours(3, 0, 0, 0)
    await app.jobs.run({ now: night })
    assert.ok(messages.includes("Removed old tasks"))
  } finally {
    await app.close()
  }
}
