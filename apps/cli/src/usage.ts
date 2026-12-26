import { readFileSync } from "node:fs"
import { parseEnv } from "node:util"

import { report, showNotice } from "@def9/telemetry"
import type { Command } from "commander"

/** The app's .env file can turn reports off for its commands too. */
function readAppChoice() {
  const name = "DEF9_TELEMETRY_DISABLED"
  if (process.env[name] !== undefined) return
  try {
    const value = parseEnv(readFileSync(".env", "utf8"))[name]
    if (value !== undefined) process.env[name] = value
  } catch {
    // There is no .env file here.
  }
}

/** The command's name as people type it, such as "ui add", without arguments. */
function commandName(command: Command) {
  const names: string[] = []
  for (let next: Command | null = command; next?.parent; next = next.parent)
    names.unshift(next.name())
  return names.join(" ")
}

/** Reports the command that ran, and whether it worked. Never what it was given. */
export function trackCommands(program: Command) {
  let running: string | undefined

  async function start(command: string) {
    // The commands about usage data don't produce any.
    if (command.split(" ")[0] === "telemetry") return
    readAppChoice()
    showNotice((text) => process.stderr.write(`${text}\n\n`))
    // The menu reports what was picked in it.
    if (command === "tui") return
    if (command === "develop") {
      // It runs until someone stops it, which ends the process.
      void report({
        name: "cli command",
        properties: { command, outcome: "started" },
      })
      return
    }
    running = command
  }

  async function finish(failed = Boolean(process.exitCode)) {
    if (!running) return
    const command = running
    running = undefined
    await report({
      name: "cli command",
      properties: { command, outcome: failed ? "failed" : "succeeded" },
    })
  }

  program.hook("preAction", (_program, command) => start(commandName(command)))
  return { start, finish }
}
