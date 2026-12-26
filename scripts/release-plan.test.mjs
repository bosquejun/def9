import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { test } from "node:test"

import { planRelease } from "./release-plan.mjs"

/**
 * A repository whose 0.1.0 is published, with the steps that people and the
 * release workflow take. CI fails each commit until a test says otherwise.
 */
function repository(t) {
  const cwd = mkdtempSync(join(tmpdir(), "def9-release-plan-"))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  const results = new Map()
  let minutes = 0

  function git(...args) {
    const date = new Date(Date.UTC(2026, 11, 22, 0, minutes++)).toISOString()
    return execFileSync("git", args, {
      cwd,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      env: {
        ...process.env,
        // Settings such as signed commits don't belong in these repositories.
        GIT_CONFIG_GLOBAL: "/dev/null",
        GIT_CONFIG_NOSYSTEM: "1",
        GIT_AUTHOR_NAME: "Def9",
        GIT_AUTHOR_EMAIL: "def9@example.com",
        GIT_AUTHOR_DATE: date,
        GIT_COMMITTER_NAME: "Def9",
        GIT_COMMITTER_EMAIL: "def9@example.com",
        GIT_COMMITTER_DATE: date,
      },
    }).trim()
  }
  function commit(message, files = {}) {
    for (const [file, content] of Object.entries(files)) {
      mkdirSync(dirname(join(cwd, file)), { recursive: true })
      writeFileSync(join(cwd, file), content)
    }
    git("add", "--all")
    git("commit", "--allow-empty", "--message", message)
    return git("rev-parse", "HEAD")
  }
  function raise(version) {
    rmSync(join(cwd, ".changeset"), { recursive: true, force: true })
    return commit(`chore: release ${version}`, {
      ".changeset/config.json": "{}\n",
      "packages/def9/package.json": `{\n  "name": "@def9/core",\n  "version": "${version}"\n}\n`,
    })
  }
  /** Merges a commit or a branch into main, and returns main's new commit. */
  function merge(name, { squash = false } = {}) {
    if (squash) {
      git("merge", "--squash", name)
      return commit(`${name} (#1)`)
    }
    git("merge", "--no-ff", "--message", `Merge ${name}`, name)
    return git("rev-parse", "HEAD")
  }

  git("init", "--quiet", "--initial-branch", "main")
  raise("0.1.0")
  git("tag", "v0.1.0")

  return {
    commit,
    git,
    merge,
    /** Merges a pull request that adds a file. */
    mergeChange(name, { changeset = true, squash } = {}) {
      git("switch", "--quiet", "--create", name)
      commit(name, {
        [`${name}.txt`]: name,
        ...(changeset ? { [`.changeset/${name}.md`]: name } : {}),
      })
      git("switch", "--quiet", "main")
      return merge(name, { squash })
    },
    /** Updates the release pull request from main, as the workflow does. */
    propose(version) {
      git("switch", "--quiet", "--force-create", "changeset-release/main")
      const release = raise(version)
      git("update-ref", "refs/remotes/origin/changeset-release/main", release)
      git("switch", "--quiet", "main")
      return release
    },
    publish(version, commit) {
      git("tag", `v${version}`, commit)
    },
    ci(commit, result) {
      results.set(commit, result)
    },
    plan() {
      return planRelease({ cwd, ci: (id) => results.get(id) ?? "failed" })
    },
  }
}

test("a normal release is proposed, merged and published", (t) => {
  const { ci, merge, mergeChange, plan, propose, publish } = repository(t)
  assert.deepEqual(plan(), {})
  const change = mergeChange("invitations")
  assert.deepEqual(plan(), { propose: change })
  const release = propose("0.2.0")
  assert.deepEqual(plan(), {}, "the pull request is up to date")
  ci(release, "passed")
  const merged = merge(release)
  assert.deepEqual(plan(), { publish: merged })
  publish("0.2.0", merged)
  assert.deepEqual(plan(), {})
})

// 0.1.6 and 0.3.0. A change was merged shortly before the release, so its
// changeset was waiting in the merge. In 0.3.0 that merge also failed CI.
for (const onMain of ["passed", "failed"])
  test(`a release that misses the last change is published when CI has ${onMain} on main`, (t) => {
    const { ci, merge, mergeChange, plan, propose, publish } = repository(t)
    mergeChange("wide-pages")
    const release = propose("0.1.6")
    ci(release, "passed")
    mergeChange("usage-data")
    const merged = merge(release)
    ci(merged, onMain)
    assert.deepEqual(plan(), { publish: release, propose: merged })
    publish("0.1.6", release)
    assert.deepEqual(plan(), { propose: merged })
  })

// 0.2.0. Nothing was waiting in its merge, and CI passed there, but the next
// change was merged before that.
test("a release is published when the next change is already on main", (t) => {
  const { ci, merge, mergeChange, plan, propose, publish } = repository(t)
  mergeChange("billing")
  const release = propose("0.2.0")
  ci(release, "passed")
  const merged = merge(release)
  ci(merged, "running")
  const next = mergeChange("sign-in-email")
  ci(next, "running")
  assert.deepEqual(plan(), { publish: merged, propose: next })
  // The release is what its pull request showed, whatever else passes CI.
  const newest = mergeChange("docs", { changeset: false })
  ci(newest, "passed")
  assert.deepEqual(plan(), { publish: merged, propose: newest })
  publish("0.2.0", merged)
  assert.deepEqual(plan(), { propose: newest })
})

// 0.1.3. A clone with a commit of its own merged the release and was pushed,
// which cancelled the release's CI run on main.
test("a release is published when its CI run on main is cancelled", (t) => {
  const { ci, commit, git, merge, mergeChange, plan, propose } = repository(t)
  mergeChange("tutorial")
  const release = propose("0.1.3")
  ci(release, "passed")
  mergeChange("directory")
  const merged = merge(release)
  git("reset", "--quiet", "--hard", "main^")
  commit("docs: decide the launch plan")
  const newest = merge(merged)
  ci(newest, "running")
  assert.deepEqual(plan(), { publish: release, propose: newest })
})

test("a release that is merged too early waits for CI, and so does the next one", (t) => {
  const { ci, merge, mergeChange, plan, propose } = repository(t)
  mergeChange("teams")
  const release = propose("0.2.0")
  ci(release, "running")
  const merged = merge(release)
  assert.deepEqual(plan(), { waiting: true })
  const next = mergeChange("plan-limits")
  assert.deepEqual(plan(), { waiting: true })
  ci(release, "passed")
  assert.deepEqual(plan(), { publish: merged, propose: next })
})

test("a commit that someone added to the pull request is in the release", (t) => {
  const { ci, commit, git, merge, mergeChange, plan, propose } = repository(t)
  mergeChange("tasks")
  ci(propose("0.2.0"), "passed")
  git("switch", "--quiet", "changeset-release/main")
  const edited = commit("docs: shorten the notes", { "CHANGELOG.md": "Tasks" })
  ci(edited, "running")
  git("switch", "--quiet", "main")
  const merged = merge(edited)
  assert.deepEqual(plan(), { waiting: true })
  ci(edited, "passed")
  assert.deepEqual(plan(), { publish: merged })
})

test("a release that fails CI is never published, skipped or left unnoticed", (t) => {
  const { ci, commit, git, merge, mergeChange, plan, propose } = repository(t)
  // A branch from before the release. It passes, but it's still 0.1.0.
  git("switch", "--quiet", "--create", "docs")
  ci(commit("docs: explain caching"), "passed")
  git("switch", "--quiet", "main")
  mergeChange("cache")
  const release = propose("0.2.0")
  merge("docs")
  const merged = merge(release)
  assert.deepEqual(plan(), { stuck: true })
  // This has the release, and a change that the release notes don't mention.
  ci(mergeChange("jobs"), "passed")
  assert.deepEqual(plan(), { stuck: true })

  // Reverting it brings its changesets back, so it's proposed again.
  git("revert", "--no-edit", "--mainline", "1", merged)
  const reverted = git("rev-parse", "HEAD")
  assert.deepEqual(plan(), { propose: reverted })
  const second = propose("0.2.0")
  ci(second, "passed")
  assert.deepEqual(plan(), {})
  const mergedAgain = merge(second)
  assert.deepEqual(plan(), { publish: mergedAgain })
})

test("a fix without a changeset gets a failed release out", (t) => {
  const { ci, merge, mergeChange, plan, propose } = repository(t)
  mergeChange("setup-link")
  merge(propose("0.2.0"))
  const fix = mergeChange("flaky-check", { changeset: false })
  ci(fix, "running")
  assert.deepEqual(plan(), { waiting: true })
  ci(fix, "passed")
  assert.deepEqual(plan(), { publish: fix })
})

test("a release that is squashed into main is published from there", (t) => {
  const { ci, merge, mergeChange, plan, propose } = repository(t)
  mergeChange("webhooks", { squash: true })
  propose("0.2.0")
  const squashed = merge("changeset-release/main", { squash: true })
  ci(squashed, "running")
  assert.deepEqual(plan(), { waiting: true })
  const next = mergeChange("downloads", { squash: true })
  assert.deepEqual(plan(), { waiting: true })
  ci(squashed, "passed")
  assert.deepEqual(plan(), { publish: squashed, propose: next })
})
