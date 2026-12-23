import assert from "node:assert/strict"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { test } from "node:test"

import { siteUrl } from "../src/lib/shared.ts"

const out = join(import.meta.dirname, "../out")
const read = (path: string) => readFileSync(join(out, path), "utf8")

/** Built docs pages by URL, such as `/docs/install`. */
const docs = readdirSync(out, { recursive: true, encoding: "utf8" })
  .filter((file) => /^docs(\/.+)?\.html$/.test(file))
  .map((file) => `/${file.replace(/\.html$/, "")}`)

/** The text of a page's main heading. */
const heading = (html: string) =>
  /<h1\b[^>]*>(.*?)<\/h1>/s
    .exec(html)![1]!
    .replace(/<[^>]+>/g, "")
    .replaceAll("&#x27;", "'")
    .replaceAll("&quot;", '"')
    .replaceAll("&amp;", "&")

test("every page has Markdown at its own address with .md", () => {
  assert.ok(docs.includes("/docs") && docs.includes("/docs/client/react"))
  for (const url of docs) {
    const [first, blank, title] = read(`${url}.md`).split("\n")
    assert.equal(first, `[List of all pages](${siteUrl}/llms.txt)`, url)
    assert.equal(blank, "", url)
    assert.equal(title, `# ${heading(read(`${url}.html`))}`, url)
    assert.ok(read(`${url}.md`).includes(`\nSource: ${siteUrl}${url}\n`), url)
  }
  assert.match(read("/docs/waitlist.md"), /defineContract\(/)
})

test("the first addresses of the Markdown copies still work", () => {
  for (const url of docs)
    assert.equal(read(`/llms.mdx${url}.md`), read(`${url}.md`), url)
})

test("llms.txt lists every page's Markdown, and only files that exist", () => {
  const listed = [...read("llms.txt").matchAll(/\]\(([^)]+)\)/g)].map(
    ([, link]) => link!.replace(siteUrl, "")
  )
  assert.deepEqual(listed.sort(), docs.map((url) => `${url}.md`).sort())
  for (const file of listed) assert.ok(existsSync(join(out, file)), file)
})

test("each page links to the Markdown beside it", () => {
  for (const url of docs) {
    const html = read(`${url}.html`)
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

test("search results leave out the files for AI agents, and nothing else", () => {
  const hidden = (path: string) =>
    vercel.headers.some(
      ({ source, headers }) =>
        matchPath(source, path) &&
        headers.some(
          ({ key, value }) => key === "X-Robots-Tag" && value === "noindex"
        )
    )
  for (const path of ["/llms.txt", "/llms-full.txt"]) {
    assert.ok(existsSync(join(out, path)), path)
    assert.ok(hidden(path), path)
  }
  for (const url of docs) {
    assert.ok(!hidden(url), url)
    assert.ok(!hidden(`${url}.md`), url)
  }
  for (const path of ["/", "/robots.txt", "/sitemap.xml"])
    assert.ok(!hidden(path), path)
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
