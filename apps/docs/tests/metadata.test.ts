import assert from "node:assert/strict"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { test } from "node:test"

import { siteUrl } from "../src/lib/shared.ts"

const out = join(import.meta.dirname, "../out")
const read = (path: string) => readFileSync(join(out, path), "utf8")

/**
 * Built pages by URL, such as `/docs/install`. Not a package's page in the
 * directory, which stays out of search results.
 */
const pages = readdirSync(out, { recursive: true, encoding: "utf8" })
  .filter(
    (file) =>
      file.endsWith(".html") && !/^(404|_|preview\/|directory\/)/.test(file)
  )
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

type Node = { "@type": string; [key: string]: unknown }

/** The structured data of a page, by type. */
const structured = (html: string) => {
  const data = /<script type="application\/ld\+json">(.+?)<\/script>/.exec(html)
  const { "@context": context, "@graph": graph } = JSON.parse(data![1]!) as {
    "@context": string
    "@graph": Node[]
  }
  assert.equal(context, "https://schema.org")
  return new Map(graph.map((node) => [node["@type"], node]))
}

const decode = (text: string) =>
  text.replaceAll("&#x27;", "'").replaceAll("&quot;", '"')

test("every page describes itself in structured data", () => {
  for (const { url, html } of pages) {
    const data = structured(html)
    assert.ok(data.has("WebSite"), url)
    assert.ok(data.has("SoftwareSourceCode"), url)
    if (url === "/") continue
    const article = data.get("TechArticle")!
    assert.equal(article.url, address(url))
    assert.equal(article.description, decode(meta(html, "description")!), url)
    const trail = data.get("BreadcrumbList")!.itemListElement as {
      item: string
    }[]
    const steps = trail.map(({ item }) => item.replace(/\/$/, ""))
    assert.equal(steps[0], address("/"))
    assert.equal(steps.at(-1), address(url))
    for (const step of steps)
      assert.ok(
        pages.some((page) => address(page.url) === step),
        step
      )
    assert.equal(new Set(steps).size, steps.length, url)
  }
})

test("the questions in structured data are the ones on the page", () => {
  const { html } = pages.find(({ url }) => url === "/docs")!
  const questions = structured(html).get("FAQPage")!.mainEntity as {
    name: string
    acceptedAnswer: { text: string }
  }[]
  assert.ok(questions.length > 0)
  const visible = decode(
    html
      .replace(/<script[\s\S]*?<\/script>/g, "")
      .replace(/<!--.*?-->|<[^>]+>/g, "")
  )
  for (const { name, acceptedAnswer } of questions) {
    assert.ok(visible.includes(name), name)
    assert.ok(visible.includes(acceptedAnswer.text), acceptedAnswer.text)
  }
})

test("search results have room for each title, and say what it's about", () => {
  for (const { url, html } of pages) {
    const title = decode(/<title>([^<]+)/.exec(html)![1]!)
    const description = decode(meta(html, "description")!)
    assert.ok(title.length <= 60, `${url}: ${title}`)
    assert.equal(title.match(/Def9/g)?.length, 1, `${url}: ${title}`)
    assert.match(description, /Def9/, url)
    assert.ok(description.length <= 160, url)
  }
  const descriptions = pages.map(({ html }) => meta(html, "description"))
  assert.equal(new Set(descriptions).size, pages.length)
})

test("each page links to its plain text copy", () => {
  for (const { url, html } of pages) {
    const type = url === "/" ? "text/plain" : "text/markdown"
    const href = new RegExp(
      `<link rel="alternate" type="${type}" href="([^"]+)"`
    ).exec(html)?.[1]
    assert.ok(href && existsSync(join(out, new URL(href).pathname)), url)
  }
})

test("llms.txt introduces Def9 and links only to files that exist", () => {
  const index = read("llms.txt")
  assert.match(index, /^# Def9\n\n> /)
  for (const section of [
    "Framework",
    "Modules",
    "Client SDK",
    "UI",
    "CLI",
    "Reference",
  ])
    assert.ok(index.includes(`\n## ${section}\n`), section)
  const links = [...index.matchAll(/\]\(([^)]+)\)/g)].map(([, url]) => url!)
  assert.equal(new Set(links).size, pages.length - 1)
  for (const link of links) {
    assert.ok(link.startsWith(siteUrl), link)
    assert.ok(existsSync(join(out, new URL(link).pathname)), link)
  }
})
