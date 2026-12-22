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
