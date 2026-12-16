import { existsSync } from "node:fs"

import { compileApp } from "../build.ts"
import { commandHeading } from "../progress.ts"
import { startChild } from "./child-process.ts"

/**
 * Runs in the app's own process, so `def9` and the config resolve from the
 * app and its .env file applies, as they do for the server.
 */
const script = `
const def9 = await import("def9/server")
const { default: config } = await import("./dist/def9.config.js")
const [, action, options] = process.argv
const count = (list) => list.length + (list.length === 1 ? " migration" : " migrations")
const print = (list) => {
  for (const { source, name } of list) console.log("  " + source + "/" + name)
}
const actions = {
  async apply() {
    const applied = await def9.applyPendingMigrations(config)
    if (!applied.length) return console.log("No pending migrations.")
    console.log("Applied " + count(applied) + ":")
    print(applied)
  },
  async status() {
    const pending = await def9.pendingMigrations(config)
    const drift = await def9.databaseDrift(config)
    if (pending.length) {
      console.log(count(pending) + " pending:")
      print(pending)
    } else console.log("No pending migrations.")
    if (drift?.length) {
      console.log("\\nThe database differs from its migrations:")
      for (const difference of drift) console.log("  - " + difference)
    } else if (drift && !pending.length) console.log("The database matches its migrations.")
    if (pending.length || drift?.length) process.exitCode = 1
  },
  async new() {
    const { path, notes } = await def9.createMigration(config, JSON.parse(options))
    console.log(path ? "Wrote " + path + ". Review it before you apply it." : "No changes to write. The migrations fit the models.")
    if (notes.length) console.log("\\nNot included:")
    for (const note of notes) console.log("  - " + note)
  },
}
try {
  await actions[action]()
} catch (error) {
  for (let cause = error; cause; cause = cause.cause) console.error(cause.message ?? String(cause))
  process.exitCode = 1
}
`

async function runInApp(action: "apply" | "status" | "new", options = {}) {
  if (!existsSync("dist/def9.config.js")) {
    throw new Error(
      "Run def9 build first. This command reads the compiled dist/def9.config.js."
    )
  }
  const { code } = await startChild(process.execPath, [
    ...(existsSync(".env") ? ["--env-file=.env"] : []),
    "--input-type=module",
    "--eval",
    script,
    action,
    JSON.stringify(options),
  ]).exited
  if (code !== 0) process.exitCode = code ?? 1
}

export async function migrate() {
  commandHeading("Migrate", "Apply pending migrations")
  await runInApp("apply")
}

export async function migrateStatus() {
  commandHeading("Migration status", "List pending migrations")
  await runInApp("status")
}

/** Compiles the app first, so the migration matches the models as they are now. */
export async function migrateNew(
  name: string,
  edits: { rename: string[]; drop: string[] }
) {
  commandHeading("New migration", "Compare the models with the migrations")
  if (!(await compileApp())) return
  await runInApp("new", { name, renames: edits.rename, drops: edits.drop })
}
