import { existsSync } from "node:fs"
import { readFile, writeFile } from "node:fs/promises"
import { join, relative, sep } from "node:path"
import { fileURLToPath } from "node:url"

import { status } from "../progress.ts"
import { findPackage } from "../versions.ts"
import { runDef9, type PackageManager } from "./project.ts"

const agentsFile = "AGENTS.md"
// Claude Code skips AGENTS.md in a project that has one of these.
const claudeFiles = ["CLAUDE.md", ".claude/CLAUDE.md"]

const blockPattern = /<!-- def9:start\b.*?-->.*?<!-- def9:end -->/s
const importPattern = /(?:^|\s)@(?:\.{1,2}\/)*AGENTS\.md\b/

/**
 * Def9's block for this app. The text comes from the CLI the app has
 * installed, because `def9 upgrade` still runs the version it replaces. Older
 * versions fill in newer texts, so keep to these two placeholders.
 */
async function renderBlock(manager: PackageManager) {
  const root = process.cwd()
  const own = fileURLToPath(
    new URL("../../templates/agents.md", import.meta.url)
  )
  const cli = findPackage("@def9/cli", root)
  const installed = cli && join(cli, "templates/agents.md")
  const template = await readFile(
    installed && existsSync(installed) ? installed : own,
    "utf8"
  )
  // A workspace can keep its packages in a folder above the app.
  const core =
    findPackage("@def9/core", root) ?? join(root, "node_modules/@def9/core")
  const docs = relative(root, join(core, "docs")).split(sep).join("/")
  return template
    .trim()
    .replaceAll("{{docs}}", docs)
    .replaceAll("{{def9}}", runDef9(manager))
}

const read = async (file: string) =>
  existsSync(file) ? await readFile(file, "utf8") : undefined

/** Rewrites Def9's block in a file that has one, and nothing around it. */
async function refresh(file: string, block: string) {
  const text = await read(file)
  if (!text?.includes("<!-- def9:start")) return
  if (!blockPattern.test(text)) {
    status(
      `${file} has the start of Def9's block without its end, so it was left alone. Remove that line and run def9 init.`,
      "warning"
    )
    return
  }
  const next = text.replace(blockPattern, () => withLineEndings(block, text))
  if (next === text) return
  await writeFile(file, next)
  status(`Updated Def9's part of ${file}`, "done")
}

const withLineEndings = (block: string, text: string) =>
  text.includes("\r\n") ? block.replaceAll("\n", "\r\n") : block

/** Adds the block after whatever the file already says. */
async function append(file: string, block: string) {
  const text = await read(file)
  const before = text?.trimEnd() ?? ""
  const added = `${before && "\n\n"}${block}\n`
  await writeFile(file, before + withLineEndings(added, text ?? ""))
  status(
    text === undefined
      ? `Created ${file} for coding agents`
      : `Added Def9's docs and commands to ${file}`,
    "done"
  )
}

/** Updates the block where it is. A file whose block was removed stays so. */
export async function refreshAgentFiles(manager: PackageManager) {
  const block = await renderBlock(manager)
  for (const file of [agentsFile, ...claudeFiles]) await refresh(file, block)
}

/** Tells coding agents where the installed version's docs are. */
export async function writeAgentFiles(manager: PackageManager) {
  const block = await renderBlock(manager)
  await refreshAgentFiles(manager)

  if (!(await read(agentsFile))?.includes("<!-- def9:start"))
    await append(agentsFile, block)

  const present = claudeFiles.filter((file) => existsSync(file))
  const texts = await Promise.all(present.map(read))
  const covered = texts.some(
    (text) =>
      text?.includes("<!-- def9:start") || importPattern.test(text ?? "")
  )
  if (present[0] && !covered) await append(present[0], block)
}
