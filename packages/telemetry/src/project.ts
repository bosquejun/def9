import { randomUUID } from "node:crypto"
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { z } from "zod"

const fileName = "telemetry.json"

const projectSchema = z.object({
  /** Random, and made for this copy of the project. */
  id: z.uuid().optional(),
  /** The last day the app reported a start in development. */
  reportedOn: z.string().optional(),
})
type Project = z.infer<typeof projectSchema>

const folderOf = (root: string) => join(root, ".def9")

function readProject(root: string): Project {
  try {
    const text = readFileSync(join(folderOf(root), fileName), "utf8")
    return projectSchema.parse(JSON.parse(text))
  } catch {
    return {}
  }
}

/**
 * Keeps the file out of git. A committed ID would be shared by every fork, and
 * would tie the reports of a public project to its owner. The rest of `.def9`
 * is meant to be committed.
 */
function ignoreFile(folder: string) {
  const path = join(folder, ".gitignore")
  let text: string
  try {
    text = readFileSync(path, "utf8")
  } catch (error) {
    if (!(error instanceof Error && "code" in error && error.code === "ENOENT"))
      throw error
    // It ignores itself too, so running an app never shows up in git.
    return writeFileSync(path, `.gitignore\n${fileName}\n`)
  }
  const ignored = text
    .split(/\r?\n/)
    .some((line) => ["*", fileName, `/${fileName}`].includes(line.trim()))
  if (ignored) return
  const separator = text && !text.endsWith("\n") ? "\n" : ""
  writeFileSync(path, `${text}${separator}${fileName}\n`)
}

/** Some servers have no writable project folder, so this can do nothing. */
function saveProject(root: string, changes: Project) {
  try {
    const folder = folderOf(root)
    mkdirSync(folder, { recursive: true })
    ignoreFile(folder)
    const next = { ...readProject(root), ...changes }
    writeFileSync(join(folder, fileName), JSON.stringify(next, null, 2) + "\n")
  } catch {
    // The app keeps its ID until it stops.
  }
}

const unsavedIds = new Map<string, string>()

/** The random ID of the project in this folder. */
export function projectId(root: string) {
  const id = readProject(root).id ?? unsavedIds.get(root)
  if (id) return id
  const created = randomUUID()
  unsavedIds.set(root, created)
  saveProject(root, { id: created })
  return created
}

/** Remembers that the project reported today, and returns whether it already had. */
export function markReported(root: string) {
  const today = new Date().toISOString().slice(0, 10)
  if (readProject(root).reportedOn === today) return true
  saveProject(root, { reportedOn: today })
  return false
}
