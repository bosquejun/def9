import { execFile } from "node:child_process"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { TestContext } from "node:test"
import { promisify } from "node:util"

const entry = new URL("../../dist/index.js", import.meta.url).href

export async function makeFolder(t: TestContext) {
  const folder = await mkdtemp(join(tmpdir(), "def9 usage "))
  t.after(() => rm(folder, { recursive: true, force: true }))
  return folder
}

/** Starts and stops a project's app that prints its reports, and returns them. */
export async function runApp({
  home,
  root,
  reporter,
  env = {},
}: {
  home: string
  root: string
  /** What the app's admin decided. Without it, the app has no admin. */
  reporter?: string | null
  env?: NodeJS.ProcessEnv
}) {
  const script = `
    const { countScreen, reportApp } = await import(${JSON.stringify(entry)})
    const app = reportApp({
      root: ${JSON.stringify(root)},
      moduleIds: ["auth", "admin", "payroll"],
      write: (text) => console.log(text),
      ${reporter === undefined ? "" : `readReporter: async () => ${JSON.stringify(reporter)} ?? undefined,`}
    })
    countScreen("auth"); countScreen("auth"); countScreen("custom")
    await app.close()`
  const { stdout, stderr } = await promisify(execFile)(
    process.execPath,
    ["--input-type=module", "--eval", script],
    {
      env: {
        ...process.env,
        XDG_CONFIG_HOME: home,
        CI: undefined,
        DO_NOT_TRACK: undefined,
        NODE_ENV: undefined,
        DEF9_TELEMETRY_DISABLED: undefined,
        DEF9_TELEMETRY_DEBUG: "1",
        ...env,
      },
    }
  )
  const reports = stderr
    .split("\n")
    .filter((line) => line.startsWith("Def9 usage data"))
    .map((line) => JSON.parse(line.slice(line.indexOf("{"))))
  return { stdout, reports, events: reports.map(({ event }) => event) }
}
