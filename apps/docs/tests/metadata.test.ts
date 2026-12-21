import assert from "node:assert/strict"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { test } from "node:test"

import { siteUrl } from "../src/lib/shared.ts"

const out = join(import.meta.dirname, "../out")
const read = (path: string) => readFileSync(join(out, path), "utf8")

/** Built pages by URL, such as `/docs/install`. */
const pages = readdirSync(out, { recursive: true, encoding: "utf8" })
  .filter((file) => file.endsWith(".html") && !/^(404|_)/.test(file))
  .map((file) => ({
    url: `/${file.replace(/\.html$/, "").replace(/^index$/, "")}`,
    html: read(file),
  }))

const address = (path: string) => new URL(path, siteUrl).href.replace(/\/$/, "")

/** The content of a page's meta tag, by name or property. */
const meta = (html: string, name: string) =>
  new RegExp(`<meta (?:name|property)="${name}" content="([^"]*)"`).exec(
    html
  )?.[1]

test("each page has its own canonical address, title and link preview", () => {
  const titles = new Set<string>()
  for (const { url, html } of pages) {
    const canonical = /<link rel="canonical" href="([^"]+)"/.exec(html)?.[1]
    assert.equal(canonical?.replace(/\/$/, ""), address(url), url)
    assert.equal(meta(html, "og:url")?.replace(/\/$/, ""), address(url), url)
    assert.equal(meta(html, "og:description"), meta(html, "description"), url)
    assert.equal(meta(html, "twitter:card"), "summary_large_image", url)
    const image = meta(html, "og:image") ?? ""
    assert.ok(image.startsWith(siteUrl), url)
    assert.ok(existsSync(join(out, new URL(image).pathname)), url)
    titles.add(/<title>([^<]+)/.exec(html)![1]!)
  }
  assert.equal(titles.size, pages.length)
})

test("the sitemap lists every page, and robots.txt points to it", () => {
  const listed = [...read("sitemap.xml").matchAll(/<loc>([^<]+)/g)].map(
    ([, url]) => url!.replace(/\/$/, "")
  )
  assert.deepEqual(listed.sort(), pages.map(({ url }) => address(url)).sort())
  assert.ok(read("robots.txt").includes(`Sitemap: ${siteUrl}/sitemap.xml`))
})

test("the manifest and its icons are there", () => {
  const home = pages.find(({ url }) => url === "/")!.html
  assert.match(home, /<link rel="manifest" href="\/manifest.webmanifest"/)
  const { icons } = JSON.parse(read("manifest.webmanifest")) as {
    icons: { src: string; sizes: string }[]
  }
  for (const { src, sizes } of icons) {
    const width = readFileSync(join(out, src)).readUInt32BE(16)
    assert.equal(`${width}x${width}`, sizes, src)
  }
  for (const [, href] of home.matchAll(
    /<link rel="(?:icon|apple-touch-icon)" href="([^"?]+)/g
  )) {
    assert.ok(existsSync(join(out, href!)), href)
  }
})

test("the home page describes Def9 to search engines", () => {
  const home = pages.find(({ url }) => url === "/")!.html
  const data = /<script type="application\/ld\+json">(.+?)<\/script>/.exec(home)
  assert.equal(JSON.parse(data![1]!)["@context"], "https://schema.org")
})
