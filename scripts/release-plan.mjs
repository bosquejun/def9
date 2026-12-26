// Decides what the release workflow does next. It looks at main, the tags and
// CI's results, never at the event that started it, so a run that fails or never
// starts is made up for by the next one.
import { execFileSync } from "node:child_process"

const manifest = "packages/def9/package.json"
const releaseBranch = "refs/remotes/origin/changeset-release/main"

/**
 * Plans for the commit that is checked out, which has to be the newest main.
 *   publish  the commit that a merged version is published from
 *   propose  the commit that the pull request for the next version starts from
 *   waiting  a version is merged, and CI hasn't finished with it
 *   stuck    a version is merged, and CI hasn't passed on it
 * `ci` says whether a commit "passed", "failed" or is still "running".
 */
export function planRelease({ ci, cwd }) {
  const git = (...args) =>
    execFileSync("git", args, { cwd, encoding: "utf8" }).trim()
  const files = (commit) => git("rev-parse", `${commit}^{tree}`)
  const hasChangesets = (commit) =>
    git("ls-tree", "--name-only", commit, ".changeset/")
      .split("\n")
      .some((file) => file.endsWith(".md"))

  const newest = git("rev-parse", "HEAD")
  const { version } = JSON.parse(git("show", `${newest}:${manifest}`))

  // Proposing the same commit again would start CI again, which starts this.
  const proposed = git("for-each-ref", "--format=%(parent)", releaseBranch)
  const next =
    hasChangesets(newest) && proposed !== newest ? { propose: newest } : {}

  // Publishing ends with the tag, so a version without one isn't out yet.
  if (git("tag", "--list", `v${version}`)) return next

  // Every commit since the one that raised the version, each with its parents.
  const search = `-S"version": "${version}"`
  const raised = git("log", "-1", "--format=%H", search, "--", manifest)
  const range = ["--reverse", "--ancestry-path", `${raised}..`]
  const later = git("log", "--format=%H %P", ...range)
    .split("\n")
    .map((line) => line.split(" "))
  // Someone may have added commits to the pull request, and merged those too.
  let last = raised
  for (const [commit, ...parents] of later)
    if (parents.join() === last) last = commit

  // What the pull request showed comes first. A later commit can stand in when
  // CI fails, unless its changesets hold changes that the notes don't mention.
  const commits = [last, raised, ...later.map(([commit]) => commit)].filter(
    (commit) => commit && !hasChangesets(commit)
  )
  for (const commit of commits) {
    const result = ci(commit)
    // The next version stays out of the way until this one is published.
    if (result === "running") return { waiting: true }
    if (result !== "passed") continue
    // Merging the pull request usually changes nothing else. Then the tag goes
    // on the merge, not on the pull request's own commit.
    const publish = commits.findLast((other) => files(other) === files(commit))
    return { publish, ...next }
  }
  return { stuck: true }
}
