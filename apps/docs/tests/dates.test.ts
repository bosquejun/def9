import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { after, test } from "node:test"

import { pageDates } from "../scripts/dates.ts"
import { directoryRoute, siteUrl } from "../src/lib/shared.ts"

const run = (cwd: string, args: string[], env = {}) =>
  execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    env: { ...process.env, ...env },
    stdio: ["ignore", "pipe", "pipe"],
  }).trim()

const scratch = mkdtempSync(join(tmpdir(), "def9-dates-"))
after(() => rmSync(scratch, { recursive: true }))

/** A repository with a page from May, one from June and one with a table. */
function repository(name: string) {
  const root = join(scratch, name)
  const pages = join(root, "docs")
  mkdirSync(join(pages, "(guide)"), { recursive: true })
  run(root, ["init", "--quiet"])
  const commit = (day: string, files: Record<string, string>) => {
    for (const [file, text] of Object.entries(files))
      writeFileSync(join(pages, file), text)
    run(root, ["add", "."])
    const who = ["-c", "user.name=Test", "-c", "user.email=test@example.com"]
    const how = ["-c", "commit.gpgsign=false", "commit", "--quiet", "-m", day]
    run(root, [...who, ...how], {
      GIT_AUTHOR_DATE: "2020-01-01T00:00:00Z",
      GIT_COMMITTER_DATE: `${day}T23:00:00-05:00`,
    })
  }
  commit("2026-05-01", { "(guide)/may.mdx": "May", "june.mdx": "May" })
  commit("2026-06-01", {
    "june.mdx": "June",
    "table.mdx": "<include>../generated/table.mdx</include>",
  })
  return { root, pages, commit }
}

const may = "2026-05-02T04:00:00.000Z"
const june = "2026-06-02T04:00:00.000Z"

/** What Vercel builds from: the newest commits, with no remote. */
function shallowClone(root: string, name: string) {
  const clone = join(scratch, name)
  run(scratch, ["clone", "--quiet", "--depth=1", `file://${root}`, clone])
  run(clone, ["remote", "remove", "origin"])
  return join(clone, "docs")
}

test("a page's date is its own last commit, unless a table is included", () => {
  const { pages } = repository("full")
  assert.deepEqual(pageDates(pages), {
    "(guide)/may.mdx": may,
    "june.mdx": june,
  })
})

test("a page that isn't committed as it is has no date", () => {
  const { root, pages } = repository("edited")
  writeFileSync(join(pages, "june.mdx"), "July")
  writeFileSync(join(pages, "new.mdx"), "July")
  assert.deepEqual(pageDates(pages), { "(guide)/may.mdx": may })
  run(root, ["add", "."])
  assert.deepEqual(pageDates(pages), { "(guide)/may.mdx": may })
})

test("a shallow clone has no dates until it gets the full history", (t) => {
  const warn = t.mock.method(console, "warn", () => {})
  const { root } = repository("origin")
  const pages = shallowClone(root, "shallow")
  // Git alone would say that the page from May changed in June.
  const wrong = run(pages, ["log", "-1", "--format=%cs", "--", "(guide)"])
  assert.equal(wrong, "2026-06-01")

  assert.deepEqual(pageDates(pages), {})
  assert.deepEqual(pageDates(pages, `file://${scratch}/missing`), {})
  assert.equal(warn.mock.callCount(), 2)
  assert.deepEqual(pageDates(pages, `file://${root}`), {
    "(guide)/may.mdx": may,
    "june.mdx": june,
  })
})

test("a folder outside Git has no dates", (t) => {
  t.mock.method(console, "warn", () => {})
  const pages = join(scratch, "plain")
  mkdirSync(pages)
  writeFileSync(join(pages, "page.mdx"), "Text")
  assert.deepEqual(pageDates(pages), {})
})

const site = join(import.meta.dirname, "..")
const content = join(site, "content/docs")
const read = (path: string) => readFileSync(join(site, "out", path), "utf8")

/** The three places that show each page's date. */
const built = readdirSync(content, { recursive: true, encoding: "utf8" })
  .filter((file) => file.endsWith(".mdx"))
  .map((file) => {
    const path = file.replace(/\([^)]+\)\/|(\/?index)?\.mdx$/g, "")
    const url =
      path === "catalog" ? directoryRoute : `/docs${path && `/${path}`}`
    const html = read(`${url}.html`)
    const entry = read("sitemap.xml")
      .split("<url>")
      .find((part) => part.includes(`<loc>${siteUrl}${url}</loc>`))
    assert.ok(entry, url)
    const visible = /Last updated <time dateTime="([^"]+)">([^<]+)</.exec(html)
    return {
      file,
      url,
      shown: visible?.[1],
      text: visible?.[2],
      sitemap: /<lastmod>([^<]+)/.exec(entry)?.[1],
      data: /"dateModified":"([^"]+)"/.exec(html)?.[1],
    }
  })

test("a page shows the same date as the sitemap and structured data", () => {
  for (const { url, shown, text, sitemap, data } of built) {
    assert.equal(sitemap, shown, url)
    assert.equal(data, shown, url)
    if (!shown) continue
    const [day, month, year] = text!.split(" ")
    assert.equal(
      new Date(`${day} ${month} ${year} UTC`).toISOString().slice(0, 10),
      shown.slice(0, 10),
      url
    )
  }
  // The home page has no file of its own to date.
  assert.match(
    read("sitemap.xml"),
    new RegExp(`<loc>${siteUrl}/?</loc>\\s*</url>`)
  )
})

test("only pages that Git can date have one", () => {
  const complete =
    run(site, ["rev-parse", "--is-shallow-repository"]) === "false"
  const hasTable = ({ file }: { file: string }) =>
    readFileSync(join(content, file), "utf8").includes("/generated/")
  assert.ok(built.some(hasTable))

  for (const page of built) {
    const { file, url, shown } = page
    if (hasTable(page)) {
      assert.equal(shown, undefined, url)
      continue
    }
    const path = join("content/docs", file)
    const clean = run(site, ["status", "--porcelain", "--", path]) === ""
    const committed = run(site, ["log", "-1", "--format=%cI", "--", path])
    const expected =
      complete && clean ? new Date(committed).toISOString() : undefined
    assert.equal(shown, expected, url)
  }
})
