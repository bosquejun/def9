#!/usr/bin/env node
// Publishes the version that `bun run version-packages` prepared, then writes
// one GitHub release for all the packages. The release workflow runs it once a
// version is merged. Running it again continues where a failed run stopped.
//   --plan     print what the release workflow would do next
//   --notes    print the release notes
//   --dry-run  pack everything and ask npm to check it, without publishing
import { execFileSync } from "node:child_process"
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"

import { pack, packages } from "./packages.mjs"
import { planRelease } from "./release-plan.mjs"

const mode = process.argv[2]
// Without an option this publishes, so a mistyped one has to stop here.
if (mode && !["--plan", "--notes", "--dry-run"].includes(mode))
  throw new Error(`Unknown option ${mode}`)

const run = (command, args) => execFileSync(command, args, { stdio: "inherit" })

const versions = new Set(packages.map(({ manifest }) => manifest.version))
const [version] = versions
const tag = `v${version}`

/** Stops with a message that GitHub also shows on the run's own page. */
function stop(message) {
  console.error(process.env.GITHUB_ACTIONS ? `::error::${message}` : message)
  process.exit(1)
}

/** What CI says about a commit, on `main` or on a pull request. */
function ci(commit) {
  const runs = JSON.parse(
    execFileSync("gh", [
      "run",
      "list",
      "--workflow",
      "ci.yml",
      "--commit",
      commit,
      "--json",
      "status,conclusion",
    ]).toString()
  )
  if (runs.some(({ conclusion }) => conclusion === "success")) return "passed"
  return runs.some(({ status }) => status !== "completed")
    ? "running"
    : "failed"
}

/** Prints the commits for the workflow, and says why when there are none. */
function printPlan() {
  const cwd = fileURLToPath(new URL("../", import.meta.url))
  const { publish, propose, waiting, stuck } = planRelease({ ci, cwd })
  if (stuck)
    stop(
      `Def9 ${version} is merged, but CI hasn't passed on it. Run CI again on its pull request. If it can't pass, revert that pull request, and its changes are proposed again.`
    )
  if (publish) console.log(`publish=${publish}`)
  if (propose) console.log(`propose=${propose}`)
  if (waiting) console.error(`Def9 ${version} is merged and waits for CI.`)
  else if (!publish && !propose) console.error("There is nothing to do.")
}

/** A package's changelog for this version, which only a release writes. */
function changes({ cwd }) {
  const file = join(cwd, "CHANGELOG.md")
  if (!existsSync(file)) return undefined
  return readFileSync(file, "utf8")
    .split(/^## /m)
    .find((section) => section.startsWith(`${version}\n`))
}

/** Joins the changelogs, because one change can appear in several packages. */
function releaseNotes() {
  const headings = {
    Major: "Main changes",
    Minor: "Main changes",
    Patch: "Fixes and additions",
  }
  const groups = new Map()
  for (const pkg of packages) {
    for (const section of (changes(pkg) ?? "").split(/^### /m).slice(1)) {
      const heading = headings[section.split(" ")[0]]
      const entries = groups.get(heading) ?? new Set()
      groups.set(heading, entries)
      for (const entry of section.split(/^- /m).slice(1)) {
        const text = entry.replace(/^[0-9a-f]{7,}: /, "").trim()
        if (!text.startsWith("Updated dependencies")) entries.add(`- ${text}`)
      }
    }
  }
  const body = [...new Set(Object.values(headings))]
    .filter((heading) => groups.get(heading)?.size)
    .map((heading) => `## ${heading}\n\n${[...groups.get(heading)].join("\n")}`)
  return [
    ...body,
    "## Upgrade\n\nRun `npx def9 upgrade` in your app, then `npx def9 migrate`.",
  ].join("\n\n")
}

function isPrepared() {
  const pending = readdirSync(
    fileURLToPath(new URL("../.changeset/", import.meta.url))
  ).some((file) => file.endsWith(".md"))
  return !pending && versions.size === 1 && packages.every(changes)
}

async function isPublished({ manifest: { name } }) {
  const response = await fetch(
    `https://registry.npmjs.org/${encodeURIComponent(name)}`,
    { headers: { accept: "application/vnd.npm.install-v1+json" } }
  )
  if (response.status === 404) return false
  if (!response.ok)
    throw new Error(`npm answered ${response.status} for ${name}`)
  return version in (await response.json()).versions
}

function hasRelease() {
  try {
    execFileSync("gh", ["release", "view", tag], { stdio: "ignore" })
    return true
  } catch {
    return false
  }
}

async function publish(dryRun) {
  // `def9 upgrade` looks for a new core, and new apps start from the CLI, so
  // those two appear last, when the packages they install are there.
  const last = ["@def9/core", "@def9/cli"]
  const ordered = packages.toSorted(
    (a, b) => last.indexOf(a.manifest.name) - last.indexOf(b.manifest.name)
  )
  const folder = mkdtempSync(join(tmpdir(), "def9-release-"))
  try {
    // Pack everything first, so a broken package stops the whole release.
    const archives = []
    for (const pkg of ordered) {
      if (await isPublished(pkg)) continue
      archives.push(await pack(pkg, folder))
    }
    for (const archive of archives) {
      const manifest = execFileSync("tar", [
        "-xzOf",
        archive,
        "package/package.json",
      ]).toString()
      if (/"(?:workspace|catalog):/.test(manifest))
        throw new Error(`${archive} still has workspace ranges`)
    }
    for (const archive of archives)
      run("npm", [
        "publish",
        archive,
        "--access",
        "public",
        ...(process.env.GITHUB_ACTIONS ? ["--provenance"] : []),
        ...(dryRun ? ["--dry-run"] : []),
      ])
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
  if (dryRun || hasRelease()) return
  const commit = execFileSync("git", ["rev-parse", "HEAD"]).toString().trim()
  try {
    run("gh", [
      "release",
      "create",
      tag,
      "--target",
      commit,
      "--title",
      `Def9 ${version}`,
      "--notes",
      releaseNotes(),
    ])
  } catch {
    // A workflow may not tag a commit whose workflow files differ from main's.
    stop(
      `npm has Def9 ${version}, but GitHub didn't create its release. Run this job again, unless a newer commit on main changed a workflow. Then only a person can create it: check out ${commit} in your own clone and run node scripts/release.mjs.`
    )
  }
}

if (mode === "--plan") {
  printPlan()
} else if (mode === "--notes") {
  console.log(releaseNotes())
} else if (!isPrepared()) {
  throw new Error("Run bun run version-packages first.")
} else {
  await publish(mode === "--dry-run")
}
