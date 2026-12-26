// Runs commands as a reader of the site types them: in sh, or in the PowerShell
// that comes with Windows.
import { execFileSync } from "node:child_process"
import { existsSync, mkdirSync } from "node:fs"
import { delimiter, join } from "node:path"
import { setTimeout as delay } from "node:timers/promises"

export const windows = process.platform === "win32"

/** What a reader's terminal has set, without Bun or anything of this checkout. */
export function readerEnv(home, given) {
  // A check isn't usage.
  const variables = { DEF9_TELEMETRY_DISABLED: "true", ...given }
  const isOurs = (dir) =>
    dir.includes("node_modules") ||
    ["bun", "bun.exe"].some((file) => existsSync(join(dir, file)))
  const PATH = process.env.PATH.split(delimiter)
    .filter((dir) => !isOurs(dir))
    .join(delimiter)
  if (!windows) return { PATH, HOME: home, ...variables }
  const APPDATA = join(home, "AppData", "Roaming")
  // Node's installer makes this folder, and npx fails without it.
  mkdirSync(join(APPDATA, "npm"), { recursive: true })
  const system =
    "ComSpec NUMBER_OF_PROCESSORS OS PATHEXT PROCESSOR_ARCHITECTURE ProgramData ProgramFiles SystemDrive SystemRoot TEMP TMP USERNAME windir"
  return {
    ...Object.fromEntries(
      system.split(" ").map((name) => [name, process.env[name]])
    ),
    PATH,
    USERPROFILE: home,
    APPDATA,
    LOCALAPPDATA: join(home, "AppData", "Local"),
    ...variables,
  }
}

const powershell = (line) => [
  "powershell.exe",
  // Without a stop, a command that doesn't exist would count as a success.
  ["-NoProfile", "-NonInteractive", "-Command"].concat(
    `$ErrorActionPreference = 'Stop'; ${line}; exit $LASTEXITCODE`
  ),
]

/** The file and arguments that start a command from the reader's shell. */
export function typed(cmd, args) {
  if (!windows) return [cmd, args]
  // Only what a reader would have to quote is quoted.
  const words = [cmd, ...args].map((word) =>
    /^[\w@./\\:=~-]+$/.test(word) ? word : `'${word.replaceAll("'", "''")}'`
  )
  return powershell(words.join(" "))
}

/** Sends a page's request with the shell it's written for, and parses the answer. */
export function request(code, lang, options) {
  let [file, args] = ["sh", ["-c", code]]
  if (lang === "powershell")
    [file, args] = powershell(`${code} | ConvertTo-Json -Depth 10`)
  // The site sends readers on Windows to Git Bash for curl.
  else if (windows)
    file = join(process.env.ProgramFiles, "Git", "bin", "bash.exe")
  return JSON.parse(
    execFileSync(file, args, {
      ...options,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      timeout: 30000,
    })
  )
}

/** Repeats a check until it passes, and fails as it did after so many seconds. */
export async function eventually(check, seconds) {
  const deadline = Date.now() + seconds * 1000
  while (true) {
    try {
      return await check()
    } catch (err) {
      if (Date.now() > deadline) throw err
      await delay(250)
    }
  }
}
