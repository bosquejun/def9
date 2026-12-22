import { existsSync } from "node:fs"
import { readFile, realpath, writeFile } from "node:fs/promises"
import { join, relative, sep } from "node:path"
import { fileURLToPath } from "node:url"

import { status } from "../progress.ts"
import { findPackage } from "../versions.ts"
import { runDef9, type PackageManager } from "./project.ts"

const agentsFile = "AGENTS.md"
/** Claude Code's own files, and the line that makes each include AGENTS.md. */
const claudeImports = {
  "CLAUDE.md": "@AGENTS.md",
  ".claude/CLAUDE.md": "@../AGENTS.md",
}

const blockStart = "<!-- def9:start"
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

const withLineEndings = (block: string, text: string) =>
  text.includes("\r\n") ? block.replaceAll("\n", "\r\n") : block

/**
 * Updates Def9's block in AGENTS.md and nothing around it. A file whose block
 * was removed stays so.
 */
export async function refreshAgentsFile(manager: PackageManager) {
  const text = await read(agentsFile)
  if (!text?.includes(blockStart)) return
  if (!blockPattern.test(text)) {
    status(
      `${agentsFile} has the start of Def9's block without its end, so it was left alone. Remove that line and run def9 init.`,
      "warning"
    )
    return
  }
  const block = await renderBlock(manager)
  const next = text.replace(blockPattern, () => withLineEndings(block, text))
  if (next === text) return
  await writeFile(agentsFile, next)
  status(`Updated Def9's part of ${agentsFile}`, "done")
}

/** Tells coding agents where the installed version's docs are. */
export async function writeAgentsFile(manager: PackageManager) {
  const text = await read(agentsFile)
  if (text?.includes(blockStart)) {
    await refreshAgentsFile(manager)
  } else {
    // The block goes after whatever the file already says.
    const before = text?.trimEnd() ?? ""
    const added = `${before && "\n\n"}${await renderBlock(manager)}\n`
    await writeFile(agentsFile, before + withLineEndings(added, text ?? ""))
    status(
      text === undefined
        ? `Created ${agentsFile} for coding agents`
        : `Added Def9's docs and commands to ${agentsFile}`,
      "done"
    )
  }
  await suggestImport()
}

/**
 * Claude Code skips AGENTS.md in a project with a CLAUDE.md that doesn't
 * import it. That file is the developer's, so only say what to add.
 */
async function suggestImport() {
  const agents = await realpath(agentsFile)
  let missing: string | undefined
  for (const [file, line] of Object.entries(claudeImports)) {
    const text = await read(file)
    if (text === undefined) continue
    if (importPattern.test(text) || (await realpath(file)) === agents) return
    missing ??= `Add the line ${line} to ${file}. Claude Code doesn't read ${agentsFile} without it, because you have a CLAUDE.md.`
  }
  if (missing) status(missing, "warning")
}
