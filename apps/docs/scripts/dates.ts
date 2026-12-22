// When each docs page last changed, from Git. A page gets no date when the one
// Git gives could be wrong, since search engines ignore a site's dates once
// they stop trusting them.
import { execFileSync } from "node:child_process"
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"

/**
 * The time of the last commit to each page in a folder, by the page's path
 * there. Pass `remote` to fetch the rest of a shallow clone's history first.
 */
export function pageDates(folder: string, remote?: string) {
  const git = (...args: string[]) =>
    execFileSync("git", args, {
      cwd: folder,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      timeout: 60_000,
    }).trim()
  const isShallow = () =>
    git("rev-parse", "--is-shallow-repository") !== "false"

  const dates: Record<string, string> = {}
  try {
    if (remote && isShallow())
      git("fetch", "--unshallow", remote, git("rev-parse", "HEAD"))
    // Its oldest commit seems to have written every file.
    if (isShallow()) throw new Error("this clone is missing older commits")

    const edited = git("diff", "HEAD", "--name-only", "--relative", "-z")
    const uncommitted = new Set(edited.split("\0"))
    for (const page of readdirSync(folder, {
      recursive: true,
      encoding: "utf8",
    })) {
      if (!page.endsWith(".mdx") || uncommitted.has(page)) continue
      // What it includes can change without a commit to the page.
      if (readFileSync(join(folder, page), "utf8").includes("<include"))
        continue
      const date = git("log", "-1", "--format=%cI", "--", page)
      if (date) dates[page] = new Date(date).toISOString()
    }
    return dates
  } catch (error) {
    console.warn(`Pages have no dates: ${(error as Error).message}`)
    return {}
  }
}
