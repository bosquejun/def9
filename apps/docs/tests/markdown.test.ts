import assert from "node:assert/strict"
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { test } from "node:test"

import { siteUrl } from "../src/lib/shared.ts"

const out = join(import.meta.dirname, "../out")
const read = (path: string) => readFileSync(join(out, path), "utf8")

/** Built docs pages by URL, such as `/docs/install`. */
const docs = readdirSync(out, { recursive: true, encoding: "utf8" })
  .filter((file) => /^docs(\/.+)?\.html$/.test(file))
  .map((file) => `/${file.replace(/\.html$/, "")}`)

test("every page has Markdown at its own address with .md", () => {
  assert.ok(docs.includes("/docs") && docs.includes("/docs/client/react"))
  for (const url of docs) {
    const [first, blank, title] = read(`${url}.md`).split("\n")
    assert.equal(first, `[List of all pages](${siteUrl}/llms.txt)`, url)
    assert.equal(blank, "", url)
    assert.match(title!, /^# ./, url)
    assert.ok(read(`${url}.md`).includes(`\nSource: ${siteUrl}${url}\n`), url)
  }
  assert.match(read("/docs/waitlist.md"), /defineContract\(/)
})

test("the first addresses of the Markdown copies still work", () => {
  for (const url of docs)
    assert.equal(read(`/llms.mdx${url}.md`), read(`${url}.md`), url)
})

test("pages and llms.txt link to the Markdown beside each page", () => {
  const index = read("llms.txt")
  assert.ok(!index.includes("/llms.mdx/"))
  for (const url of docs) {
    const html = read(`${url}.html`)
    assert.ok(index.includes(`](${siteUrl}${url}.md)`), url)
    assert.ok(
      html.includes(
        `<link rel="alternate" type="text/markdown" href="${siteUrl}${url}.md"/>`
      ),
      url
    )
    // The copy button is drawn in the browser, from this property.
    assert.ok(html.includes(`\\"markdownUrl\\":\\"${url}.md\\"`), url)
    assert.ok(!html.includes("/llms.mdx/"), url)
  }
})

type Rule = {
  source: string
  headers: { key: string; value: string }[]
}
type Redirect = {
  source: string
  has: { type: string; value: string }[]
  destination: string
  permanent: boolean
}
const vercel = JSON.parse(
  readFileSync(join(import.meta.dirname, "../vercel.json"), "utf8")
) as { headers: Rule[]; redirects: Redirect[] }

/** The parts of a path that a rule names, if the rule applies to it. */
const matchPath = (source: string, path: string) =>
  new URLPattern({ pathname: source }).exec({ pathname: path })?.pathname.groups

test("each Markdown copy names its page as the original", () => {
  const link = (path: string) =>
    vercel.headers.flatMap(({ source, headers }) => {
      const groups = matchPath(source, path)
      if (!groups) return []
      return headers
        .filter(({ key }) => key === "Link")
        .map(({ value }) => value.replace(":path+", groups.path ?? ""))
    })
  for (const url of docs) {
    const canonical = [`<${siteUrl}${url}>; rel="canonical"`]
    assert.deepEqual(link(`${url}.md`), canonical)
    assert.deepEqual(link(`/llms.mdx${url}.md`), canonical)
    assert.deepEqual(link(url), [])
  }
})

test("only the production Vercel address redirects, page by page", () => {
  assert.equal(vercel.redirects.length, 1)
  const { source, has, destination, permanent } = vercel.redirects[0]!
  assert.equal(permanent, true)
  assert.equal(destination, `${siteUrl}/:path`)
  for (const path of ["/", ...docs, "/docs/install.md", "/llms.txt"])
    assert.equal(matchPath(source, path)?.path, path.slice(1))

  assert.deepEqual(
    has.map(({ type }) => type),
    ["host"]
  )
  const host = new RegExp(`^${has[0]!.value}$`)
  assert.match("def9.vercel.app", host)
  for (const other of [
    "def9.dev",
    "def9xvercel.app",
    "def9-git-main-bosquejuns-projects.vercel.app",
  ])
    assert.doesNotMatch(other, host)
})
