import assert from "node:assert/strict"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { test } from "node:test"

import { directoryRoute } from "../src/lib/shared.ts"

const out = join(import.meta.dirname, "../out")
const read = (path: string) => readFileSync(join(out, path), "utf8")

/** Built pages by URL, such as `/docs/install`. */
const pages = new Map(
  readdirSync(out, { recursive: true, encoding: "utf8" })
    .filter(
      (file) => file.endsWith(".html") && !/^(404|_|preview\/)/.test(file)
    )
    .map((file) => [
      `/${file.replace(/\.html$/, "").replace(/^index$/, "")}`,
      read(file),
    ])
)
const docs = [...pages.keys()].filter((url) => url.startsWith("/docs"))
const headerOf = (url: string) =>
  pages.get(url)!.match(/<header\b[^>]*id="nd-nav".*?<\/header>/s)![0]
const landingNav = headerOf("/")

test("the landing header has three short menus", () => {
  // Each closed panel follows its trigger in the static export.
  const [, ...panels] = landingNav.split(
    /<button\b[^>]*data-base-ui-navigation-menu-trigger[^>]*>/
  )
  const menus = new Map(
    panels.map((panel) => {
      const name = panel.slice(0, panel.indexOf("<"))
      assert.match(panel, /<\/button><div[^>]*\bhidden=/, name)
      const drawings = panel.match(/data-slot="header-drawing"/g)?.length
      assert.equal(drawings, name === "Tools" ? 3 : 1, name)
      const groups = [
        ...panel.matchAll(/<ul aria-label="([^"]+)">(.*?)<\/ul>/gs),
      ]
      assert.equal(groups.length, name === "Tools" ? 3 : 2, name)
      for (const [, title, list] of groups) {
        const links = list.match(/<a\b[^>]*href="\/docs/g)?.length ?? 0
        assert.ok(links >= 1 && links <= 4, `${name} / ${title}: ${links}`)
      }
      const urls = Array.from(
        panel.matchAll(/href="(\/[^"]*)"/g),
        ([, url]) => url
      )
      return [name, urls]
    })
  )
  const expected = {
    Framework: [
      "/docs",
      "/docs/install",
      "/docs/waitlist",
      "/docs/compare-saas-boilerplates",
    ],
    Modules: [
      directoryRoute,
      "/docs/auth",
      "/docs/organizations",
      "/docs/billing",
      "/docs/admin",
      "/docs/admin/screens",
    ],
    Tools: [
      "/docs/client",
      "/docs/client/react",
      "/docs/ui",
      "/docs/ui/task-editor",
      "/docs/cli",
      "/docs/cli/migrate",
    ],
  }
  assert.equal(panels.length, Object.keys(expected).length)
  assert.deepEqual([...menus.keys()], Object.keys(expected))
  for (const [section, urls] of Object.entries(expected)) {
    const links = menus.get(section)!
    assert.equal(links[0], urls[0], section)
    assert.equal(new Set(links).size, links.length, section)
    for (const url of urls) assert.ok(links.includes(url), url)
  }
})

test("the header links to the directory and the reference, and marks the current page", () => {
  const links = (page: string) =>
    Array.from(
      headerOf(page).matchAll(
        /<li class="list-none[^"]*"><a\b([^>]*)>([^<]+)<\/a>/g
      ),
      ([, attributes, title]) => ({
        title,
        url: /href="([^"]+)"/.exec(attributes)?.[1],
        current: attributes.includes('aria-current="page"'),
      })
    )
  const directory = { title: "Directory", url: directoryRoute }
  const reference = {
    title: "Reference",
    url: "/docs/reference",
    current: false,
  }
  assert.deepEqual(links("/"), [{ ...directory, current: false }, reference])
  assert.deepEqual(links(directoryRoute), [
    { ...directory, current: true },
    reference,
  ])
})

test("every docs page is linked from another docs page", () => {
  const linked = new Set(
    docs.flatMap((from) =>
      Array.from(
        pages.get(from)!.matchAll(/<a\b[^>]*?\shref="(\/docs[^"#]*)/g),
        ([, url]) => url
      ).filter((url) => url !== from)
    )
  )
  assert.deepEqual(
    docs.filter((url) => !linked.has(url)),
    []
  )
})

test("the directory is a page of its own that the docs lead to", () => {
  const html = pages.get(directoryRoute)!
  assert.match(html, /id="nd-nav"/)
  assert.doesNotMatch(html, /id="nd-sidebar"/)
  const auth = pages.get("/docs/auth")!
  assert.match(auth, new RegExp(`<a\\b[^>]*href="${directoryRoute}"`))
})

test("the docs' section switcher only opens docs pages", () => {
  // It's drawn in the browser, from this property.
  const [, tabs] = /\\"tabs\\":\[(.*?)\],\\"sidebar\\"/s.exec(
    pages.get("/docs")!
  )!
  const sections = Array.from(
    tabs.matchAll(/\\"url\\":\\"([^\\]+)\\"/g),
    ([, url]) => url
  )
  assert.equal(sections.length, 6)
  assert.ok(sections.includes("/docs/auth"))
  for (const url of sections) assert.ok(docs.includes(url), url)
})

test("the CLI menu distinguishes commands from guides", () => {
  const links = new Map(
    Array.from(
      landingNav.matchAll(
        /<a\b[^>]*href="\/docs\/cli\/([^"]+)"[^>]*>(.*?)<\/a>/gs
      ),
      ([, slug, label]) => [slug, label]
    )
  )
  assert.equal(links.get("develop"), "<code>def9 develop</code>")
  assert.equal(links.get("migrate"), "<code>def9 migrate</code>")
  assert.ok(links.has("installation"))
  assert.doesNotMatch(links.get("installation")!, /<code>|def9 /)
})

test("every internal link and anchor leads somewhere", () => {
  assert.ok(docs.length > 0)
  const broken: string[] = []
  for (const [url, html] of pages) {
    for (const [, href] of html.matchAll(/<a\b[^>]*?\shref="([^"]+)"/g)) {
      if (!/^[/#]/.test(href)) continue
      const [path, anchor] = href.split("#")
      const target = pages.get(path || url)
      const found = target
        ? !anchor || target.includes(`id="${anchor}"`)
        : existsSync(join(out, path))
      if (!found) broken.push(`${url} links to ${href}`)
    }
  }
  assert.deepEqual(broken, [])
})

test("each page has one main heading and a description", () => {
  for (const [url, html] of pages) {
    assert.equal(html.match(/<h1\b/g)?.length, 1, url)
    assert.match(html, /<meta name="description" content="[^"]+"/, url)
  }
})

test("a heading's text is only the heading, not its button's name", () => {
  let buttons = 0
  for (const url of docs) {
    for (const [, , heading] of pages
      .get(url)!
      .matchAll(/<(h[2-4])\b[^>]*\bid="[^"]+"[^>]*>(.*?)<\/\1>/gs)) {
      for (const [, attributes, content] of heading.matchAll(
        /<button\b([^>]*)>(.*?)<\/button>/gs
      )) {
        buttons++
        assert.match(attributes, /aria-label="[^"]+"/, url)
        assert.equal(content.replace(/<[^>]+>/g, ""), "", url)
      }
    }
  }
  assert.ok(buttons > 0)
})

test("each docs page has its own decorative header drawing", () => {
  const drawings = new Map<string, string>()
  for (const url of docs) {
    const header = pages
      .get(url)!
      .match(/<header\b[^>]*\bdocs-header\b[^>]*>(.*?)<\/header>/s)?.[1]
    assert.ok(header, url)
    const figures = header.match(/<svg\b[^>]*data-slot="header-drawing"[^>]*>/g)
    assert.equal(figures?.length, 1, url)
    assert.match(figures[0], /aria-hidden="true"/, url)
    // The illustration is the last child and can contain nested icon SVGs.
    const drawing = header.slice(
      header.indexOf(figures[0]),
      header.lastIndexOf("</svg>")
    )
    assert.ok(!drawings.has(drawing), `${url} repeats ${drawings.get(drawing)}`)
    drawings.set(drawing, url)
  }
})

test("the search index covers every page", () => {
  const index = read("api/search")
  for (const url of [...docs, directoryRoute])
    assert.ok(index.includes(`"${url}"`), url)
})

test("sidebar expands the group containing the active page", () => {
  for (const [url, group] of [
    ["/docs/architecture", "Fundamentals"],
    ["/docs/auth", "Identity"],
    ["/docs/client/react", "Integrations"],
    ["/docs/ui/actions", "Actions"],
    ["/docs/cli/build", "Production"],
    ["/docs/roadmap", "Resources"],
  ]) {
    const sidebar = pages
      .get(url)!
      .match(/<aside[^>]*id="nd-sidebar"[^>]*>(.*?)<\/aside>/s)![1]
    const expanded = Array.from(
      sidebar.matchAll(
        /<button[^>]*aria-expanded="true"[^>]*>(.*?)<\/button>/gs
      ),
      (m) => m[1].replace(/<[^>]*>/g, "").trim()
    ).filter(Boolean)
    assert.deepEqual(expanded, [group], url)
  }
})
