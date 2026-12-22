// Follows an app's AGENTS.md to the docs inside its installed core, as a
// coding agent would.
import assert from "node:assert/strict"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import { dirname, join } from "node:path"

import { pageCount } from "./docs-pages.mjs"

export function checkAgentDocs(app) {
  const guide = readFileSync(join(app, "AGENTS.md"), "utf8")
  const paths = Array.from(guide.matchAll(/`([^`\s]+\/docs\/[^`\s]+)`/g))
  assert.ok(paths.length, "AGENTS.md doesn't name the docs")
  for (const [, path] of paths)
    assert.ok(existsSync(join(app, path)), `AGENTS.md names ${path}`)

  const index = join(app, paths[0][1])
  const docs = dirname(index)
  const files = readdirSync(docs, { recursive: true }).filter((file) =>
    file.endsWith(".md")
  )
  assert.equal(files.length, pageCount, "The core has every page")
  const listed = new Set()
  for (const file of ["llms.txt", ...files]) {
    const text = readFileSync(join(docs, file), "utf8")
    assert.doesNotMatch(text, /(\]\(|href=")\//, `${file} links to the site`)
    for (const [, target] of text.matchAll(/\]\(([^):#\s]+\.(?:md|txt))/g)) {
      const path = join(docs, dirname(file), target)
      assert.ok(existsSync(path), `${file} links to ${target}`)
      if (file === "llms.txt") listed.add(path)
    }
  }
  assert.equal(listed.size, files.length, "llms.txt lists every page")
  console.log(`AGENTS.md leads to ${files.length} pages in the installed core.`)
}
