// Looks on npm for packages to list in the directory, and writes their files.
// The weekly workflow opens a pull request with them. Run it yourself with
// `bun run discover` to see what it finds.
import { appendFile, mkdir, writeFile } from "node:fs/promises"
import { dirname, join } from "node:path"

import { describeDiscovery, discover, filesOf } from "./directory/discover.ts"
import { readListings } from "./directory/index.ts"
import { readOwn } from "./directory/own.ts"

const root = join(import.meta.dirname, "../../..")
const { known } = await readOwn()
const discovery = await discover(await readListings(), known)

for (const { path, text } of filesOf(discovery)) {
  await mkdir(dirname(join(root, path)), { recursive: true })
  await writeFile(join(root, path), text)
}

const { added, changed, refused, notes } = discovery
const summary =
  added.length || changed.length || refused.size || notes.size
    ? describeDiscovery(discovery)
    : "Nothing new on npm."
const [body] = process.argv.slice(2)
if (body) await writeFile(body, summary + "\n")
if (process.env.GITHUB_STEP_SUMMARY)
  await appendFile(process.env.GITHUB_STEP_SUMMARY, summary + "\n")
console.log(summary)
