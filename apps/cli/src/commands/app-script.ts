import { existsSync } from "node:fs"

import { startChild } from "./child-process.ts"

/** Prints an error with its causes, which say what went wrong. */
const reporting = (script: string) => `
try {
  const { default: config } = await import("./dist/def9.config.js")
  ${script}
} catch (error) {
  for (let cause = error; cause; cause = cause.cause) console.error(cause.message ?? String(cause))
  process.exitCode = 1
}
`

/**
 * Script that stops when an operation, or something a module adds to another,
 * has no handler. The server would refuse to start, and TypeScript can't tell,
 * because a custom entry may split a module's handlers into groups.
 */
export const requireHandlers = () => `
{
  const { findMissingHandlers } = await import("@def9/core/server")
  const missing = await findMissingHandlers(config, {
    customEntry: ${existsSync("src/server.ts")},
  })
  if (missing.length) {
    throw new Error([
      ...missing.map((name) => "Missing handler for " + name),
      "Implement every operation of the contract, and everything in adds, in the module's defineHandlers().",
    ].join("\\n"))
  }
}
`

/**
 * Runs a script with the app's compiled `config` in the app's own process, so
 * `@def9/core` and the config resolve from the app and its .env file applies, as
 * they do for the server.
 */
export function startAppScript(
  script: string,
  args: string[] = [],
  options: Parameters<typeof startChild>[2] = {}
) {
  return startChild(
    process.execPath,
    [
      ...(existsSync(".env") ? ["--env-file=.env"] : []),
      "--input-type=module",
      "--eval",
      reporting(script),
      ...args,
    ],
    options
  )
}
