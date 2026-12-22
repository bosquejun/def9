// Prints the GitHub and npm numbers for .scratch/discoverability/progress.md,
// as a table row. Run it every two weeks, because GitHub deletes traffic after
// 14 days. It reads traffic through the `gh` command, signed in as a maintainer.
import { execFileSync } from "node:child_process"

const repository = "bosquejun/def9"
const days = 14

const github = (path) =>
  JSON.parse(
    execFileSync("gh", ["api", `repos/${repository}${path}`], {
      encoding: "utf8",
    })
  )

const day = (offset) =>
  new Date(Date.now() - offset * 86_400_000).toISOString().slice(0, 10)

/** Downloads up to yesterday, since npm counts a day after it ends. */
async function downloads(name) {
  const range = `${day(days)}:${day(1)}`
  const response = await fetch(
    `https://api.npmjs.org/downloads/point/${range}/${name}`
  )
  // npm knows nothing about a package until its first day is counted.
  if (response.status === 404) return "none yet"
  if (!response.ok) throw new Error(`npm answered ${response.status}`)
  return (await response.json()).downloads
}

const { stargazers_count: stars } = github("")
const views = github("/traffic/views")
const clones = github("/traffic/clones")
const [referrer] = github("/traffic/popular/referrers")

const row = [
  day(0),
  views.uniques,
  clones.uniques,
  stars,
  referrer ? `${referrer.referrer} (${referrer.uniques})` : "none",
  await downloads("@def9/cli"),
  await downloads("@def9/core"),
]
console.log(`| ${row.join(" | ")} |`)
