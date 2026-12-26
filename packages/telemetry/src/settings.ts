import { randomUUID } from "node:crypto"
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { homedir } from "node:os"
import { dirname, join } from "node:path"
import { z } from "zod"

const settingsSchema = z.object({
  /** Random, and made on this computer. It says nothing about who uses it. */
  id: z.uuid().optional(),
  enabled: z.boolean().optional(),
  /** Whether this computer has shown the notice. */
  noticed: z.boolean().optional(),
  /** The last day an app reported a start in development. */
  reportedOn: z.string().optional(),
})
type Settings = z.infer<typeof settingsSchema>

type Env = Readonly<Record<string, string | undefined>>

/** The file that remembers the choice, for every Def9 app on the computer. */
export function settingsFile(env: Env = process.env) {
  const folder =
    env.XDG_CONFIG_HOME ||
    (process.platform === "win32" && env.APPDATA) ||
    join(homedir(), ".config")
  return join(folder, "def9", "telemetry.json")
}

export function readSettings(): Settings {
  let text: string
  try {
    text = readFileSync(settingsFile(), "utf8")
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT")
      return {}
    return { enabled: false }
  }
  try {
    return settingsSchema.parse(JSON.parse(text))
  } catch {
    // It may have said no.
    return { enabled: false }
  }
}

/** Returns whether the change was saved. Some servers have no writable home. */
export function saveSettings(changes: Settings) {
  try {
    const file = settingsFile()
    mkdirSync(dirname(file), { recursive: true })
    const next = { ...readSettings(), ...changes }
    writeFileSync(file, JSON.stringify(next, null, 2) + "\n")
    return true
  } catch {
    return false
  }
}

let unsavedId: string | undefined

/** This installation's random ID. */
export function installationId() {
  const { id } = readSettings()
  if (id) return id
  unsavedId ??= randomUUID()
  saveSettings({ id: unsavedId })
  return unsavedId
}

const no = new Set(["", "0", "false", "no", "off", "n", "disabled"])
/** Any other value counts as yes, so a typo never turns reporting back on. */
const isSet = (value: string | undefined) =>
  value !== undefined && !no.has(value.trim().toLowerCase())

/** Why nothing is reported, or undefined when it is. */
export function disabledBy(env: Env = process.env) {
  if (isSet(env.DEF9_TELEMETRY_DISABLED)) return "DEF9_TELEMETRY_DISABLED"
  if (isSet(env.DO_NOT_TRACK)) return "DO_NOT_TRACK"
  if (readSettings().enabled === false) return "def9 telemetry disable"
  return undefined
}

/** Whether to print reports instead of sending them. */
export const isDebugging = (env: Env = process.env) =>
  isSet(env.DEF9_TELEMETRY_DEBUG)

/** Builds and tests would only add noise. */
export function isAutomated(env: Env = process.env) {
  return (
    isSet(env.CI) ||
    env.NODE_ENV === "test" ||
    Boolean(env.NODE_TEST_CONTEXT || env.VITEST || env.JEST_WORKER_ID)
  )
}
