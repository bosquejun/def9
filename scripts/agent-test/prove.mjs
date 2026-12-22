// Proves the checks before they judge an agent: the module in solution/ passes
// all of them, and each mistake in mistakes.mjs fails the ones it should, for
// the reason it should. No agent runs, so this costs nothing.
import assert from "node:assert/strict"
import { cpSync, readFileSync, symlinkSync, writeFileSync } from "node:fs"
import { availableParallelism } from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"

import { checkNames, runChecks } from "./checks.mjs"
import { mistakes } from "./mistakes.mjs"

const solution = fileURLToPath(new URL("./solution/", import.meta.url))

/** Adds the correct module to a new app. */
function install(app) {
  cpSync(solution, join(app, "src/modules/bookmarks"), { recursive: true })
  const config = join(app, "src/def9.config.ts")
  const source = readFileSync(config, "utf8")
  const next = source.replace(
    "modules: [auth()",
    "modules: [auth(), bookmarks()"
  )
  assert.notEqual(next, source, "The starting app's config isn't as expected")
  writeFileSync(
    config,
    `import bookmarks from "./modules/bookmarks/index.ts"\n${next}`
  )
}

function edit(app, edits) {
  for (const [file, before, after] of edits) {
    const path = join(app, file)
    const source = readFileSync(path, "utf8")
    const next = source.replace(before, () => after)
    assert.notEqual(next, source, `${file} has no ${before} to replace`)
    writeFileSync(path, next)
  }
}

/** What's wrong with the checks themselves, or nothing. */
function compare({ fails, says: [name, message] = [] }, results) {
  const failed = checkNames.filter((check) => results[check].passed === false)
  const wrong = []
  if (failed.join() !== fails.join())
    wrong.push(`failed [${failed}] instead of [${fails}]`)
  if (name && !message.test(results[name].reason ?? ""))
    wrong.push(`${name} didn't say ${message}`)
  return wrong
}

/** Runs every version in a copy of the starting app, a few at a time. */
export async function prove(start, folder) {
  const cases = [{ name: "The correct module", edits: [], fails: [] }]
  cases.push(...mistakes)
  const queue = cases.map((entry, index) => ({ ...entry, index }))
  let proven = true
  async function work() {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const app = join(folder, `case-${next.index}`)
      // Copying the packages for every case would take most of the time.
      cpSync(start, app, {
        recursive: true,
        filter: (path) => path !== join(start, "node_modules"),
      })
      symlinkSync(join(start, "node_modules"), join(app, "node_modules"))
      install(app)
      edit(app, next.edits)
      const results = await runChecks(app)
      const wrong = compare(next, results)
      console.log(`${wrong.length ? "WRONG" : "ok"}  ${next.name}`)
      const [name, message] = next.says ?? []
      if (name && !wrong.length) {
        const lines = results[name].reason.split("\n")
        const line = lines.find((text) => message.test(text))
        console.log(`      ${name}: ${line.slice(0, 160)}`)
      }
      if (!wrong.length) continue
      proven = false
      console.log(`      ${wrong.join("; ")}`)
      for (const check of checkNames)
        if (results[check].passed === false)
          console.log(`      ${check}: ${results[check].reason}`)
    }
  }
  const workers = Math.max(2, Math.floor(availableParallelism() / 2))
  await Promise.all(Array.from({ length: workers }, work))
  return proven
}
