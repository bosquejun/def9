import { createHash } from "node:crypto"
import { readFile, mkdir, lstat, writeFile } from "node:fs/promises"
import { dirname, join } from "node:path"
import semver from "semver"
import { z } from "zod"
import { readPackage, findPackageManager } from "../init/project.ts"
import { install } from "./init.ts"

const nameSchema = z
  .string()
  .regex(/^[a-z][a-z0-9-]*$/, "Choose a registry item such as resource-table.")
const pathSchema = z
  .string()
  .regex(/^src\/components\/def9\/(blocks|templates)\/[a-z][a-z0-9-]*\.tsx$/)
const entrySchema = z.object({
  name: nameSchema,
  meta: z.object({ version: z.string() }),
  files: z
    .array(z.object({ target: pathSchema, content: z.string().min(1) }))
    .min(1),
})
const lockSchema = z.record(
  pathSchema,
  z.object({ hash: z.string(), version: z.string() })
)
const hash = (text: string) => createHash("sha256").update(text).digest("hex")
const lockPath = ".def9/ui.json"

async function read(path: string) {
  try {
    return await readFile(path, "utf8")
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined
    throw error
  }
}

export async function checkedPath(path: string) {
  let current = "."
  for (const segment of path.split("/")) {
    current = join(current, segment)
    const stat = await lstat(current).catch((error) => {
      if (error.code === "ENOENT") return undefined
      throw error
    })
    if (!stat) break
    if (stat.isSymbolicLink() || (stat.isFile() && stat.nlink !== 1))
      throw new Error("Refusing to write through a link at " + current)
  }
}

function compare(before: string, after: string) {
  const old = before.split("\n"),
    next = after.split("\n")
  let start = 0,
    end = 0
  while (start < old.length && old[start] === next[start]) start++
  while (
    end < Math.min(old.length, next.length) - start &&
    old.at(-end - 1) === next.at(-end - 1)
  )
    end++
  return [
    "@@ line " + (start + 1) + " @@",
    ...old.slice(start, old.length - end).map((line) => "- " + line),
    ...next.slice(start, next.length - end).map((line) => "+ " + line),
  ].join("\n")
}

export async function ui(
  action: "add" | "diff" | "update",
  input: string,
  version: string,
  alias = "@def9/ui/components"
) {
  const name = nameSchema.parse(input)
  const prefix = z
    .string()
    .regex(/^[@a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*$/)
    .parse(alias)
  const raw = await readFile(
    new URL("../registry/" + name + ".json", import.meta.url),
    "utf8"
  ).catch((error) => {
    if (error.code === "ENOENT") throw new Error("Unknown UI item: " + name)
    throw error
  })
  const item = entrySchema.parse(JSON.parse(raw))
  if (item.name !== name || item.meta.version !== version)
    throw new Error("Use a registry bundled with this CLI version.")
  const project = await readPackage()
  if (!project)
    throw new Error("Run def9 ui next to your React project's package.json.")
  await checkedPath(lockPath)
  const previous = await read(lockPath)
  const lock = lockSchema.parse(JSON.parse(previous ?? "{}"))
  const plans = await Promise.all(
    item.files.map(async (file) => {
      const path = file.target
      await checkedPath(path)
      const before = await read(path)
      const next = file.content.replaceAll(
        'from "@def9/ui/components/',
        'from "' + prefix + "/"
      )
      return { path, before, next, changed: before !== next }
    })
  )
  if (action === "diff") {
    for (const { path, before, next, changed } of plans) {
      console.log(path + (changed ? "" : " (unchanged)"))
      if (changed) console.log(compare(before ?? "", next))
    }
    return
  }
  const installed = plans.some(({ path }) => lock[path])
  for (const { path, before, changed } of plans) {
    // A newer version of an installed template can need another block.
    if (installed && !lock[path] && before === undefined) continue
    if (action === "update" && !lock[path])
      throw new Error("Untracked file. Use ui add first: " + path)
    if (!changed) continue
    if (before === undefined && action === "add") continue
    if (
      action === "update" &&
      before !== undefined &&
      hash(before) === lock[path]?.hash
    )
      continue
    throw new Error(
      "Kept your file at " +
        path +
        ". Review it with def9 ui diff " +
        name +
        "."
    )
  }
  const deps = { ...project.data.devDependencies, ...project.data.dependencies }
  const missing: string[] = []
  const required: Record<string, string> = { react: "19", "react-dom": "19" }
  if (plans.some((p) => p.next.includes('from "@def9/ui/')))
    required["@def9/ui"] = version
  for (const [pkg, wanted] of Object.entries(required)) {
    const range = deps[pkg]
    if (!range) missing.push(pkg + "@" + wanted)
    else if (!semver.validRange(range) || !semver.intersects(range, wanted))
      throw new Error(
        "Check " +
          pkg +
          " compatibility. Expected " +
          wanted +
          ", found " +
          range +
          "."
      )
  }
  if (missing.length) await install(await findPackageManager(), missing, false)
  for (const { path, before } of plans) {
    await checkedPath(path)
    if ((await read(path)) !== before)
      throw new Error(path + " changed during installation. Retry.")
  }
  await checkedPath(lockPath)
  if ((await read(lockPath)) !== previous)
    throw new Error("The UI manifest changed. Retry.")
  for (const { path, next, changed, before } of plans) {
    if (changed) {
      await mkdir(dirname(path), { recursive: true })
      await writeFile(path, next, { flag: before === undefined ? "wx" : "w" })
      console.log("Wrote " + path)
    }
    lock[path] = { version, hash: hash(next) }
  }
  await mkdir(dirname(lockPath), { recursive: true })
  await writeFile(lockPath, JSON.stringify(lock, null, 2) + "\n")
}
