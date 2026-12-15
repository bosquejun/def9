import { existsSync } from "node:fs"

import { commandHeading } from "../progress.ts"
import { startChild } from "./child-process.ts"

/**
 * Runs in the app's own process, so `def9` and the config resolve from the
 * app and its .env file applies, as they do for the server.
 */
const script = `
const { applyPendingMigrations, pendingMigrations } = await import("def9/server")
const { default: config } = await import("./dist/def9.config.js")
const status = process.argv[1] === "status"
const count = (list) => list.length + (list.length === 1 ? " migration" : " migrations")
try {
  const list = await (status ? pendingMigrations : applyPendingMigrations)(config)
  if (!list.length) console.log("No pending migrations.")
  else {
    console.log(status ? count(list) + " pending:" : "Applied " + count(list) + ":")
    for (const { source, name } of list) console.log("  " + source + "/" + name)
    if (status) process.exitCode = 1
  }
} catch (error) {
  for (let cause = error; cause; cause = cause.cause) console.error(cause.message ?? String(cause))
  process.exitCode = 1
}
`

async function runMigrations(action: "apply" | "status") {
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
  ]).exited
  if (code !== 0) process.exitCode = code ?? 1
}

export async function migrate() {
  commandHeading("Migrate", "Apply pending migrations")
  await runMigrations("apply")
}

export async function migrateStatus() {
  commandHeading("Migration status", "List pending migrations")
  await runMigrations("status")
}
