import assert from "node:assert/strict"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { test } from "node:test"

const out = join(import.meta.dirname, "../out")
const read = (path: string) => readFileSync(join(out, path), "utf8")

/** Built pages by URL, such as `/docs/install`. */
const pages = new Map(
  readdirSync(out, { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith(".html") && !/^(404|_)/.test(file))
    .map((file) => [
      `/${file.replace(/\.html$/, "").replace(/^index$/, "")}`,
      read(file),
    ])
)
const docs = [...pages.keys()].filter((url) => url.startsWith("/docs"))
const landingNav = pages
  .get("/")!
  .match(/<header\b[^>]*id="nd-nav".*?<\/header>/s)![0]

test("the five landing menus link to every docs page in named groups", () => {
  // Each closed panel follows its trigger in the static export.
  const [, ...panels] = landingNav.split(
    /<button\b[^>]*data-base-ui-navigation-menu-trigger[^>]*>/
  )
  const menus = new Map(
    panels.map((panel) => {
      const name = panel.slice(0, panel.indexOf("<"))
      assert.match(panel, /<\/button><div[^>]*\bhidden=/, name)
      assert.match(panel, /data-slot="header-drawing"/, name)
      const groups = [
        ...panel.matchAll(/<ul aria-label="([^"]+)">(.*?)<\/ul>/gs),
      ]
      assert.equal(groups.length, 3, name)
      for (const [, title, list] of groups) {
        assert.match(list, /<a\b[^>]*href="\/docs/, `${name} / ${title}`)
      }
      const urls = Array.from(
        panel.matchAll(/href="(\/docs[^"]*)"/g),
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
      "/docs/catalog",
      "/docs/auth",
      "/docs/organizations",
      "/docs/admin",
      "/docs/multi-tenant-api",
    ],
    "Client SDK": ["/docs/client", "/docs/client/react", "/docs/client/vue"],
    CLI: [
      "/docs/cli",
      "/docs/cli/add",
      "/docs/cli/upgrade",
      "/docs/cli/migrate",
    ],
    Reference: [
      "/docs/reference",
      "/docs/packages",
      "/docs/core-api",
      "/docs/environment",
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
  const destinations = new Set([...menus.values()].flat())
  assert.deepEqual(
    docs.filter((url) => !destinations.has(url)),
    []
  )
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
  assert.equal(links.get("upgrade"), "<code>def9 upgrade</code>")
  assert.equal(links.get("migrate-new"), "<code>def9 migrate new</code>")
  for (const guide of ["installation", "tui", "environment", "appearance"]) {
    assert.ok(links.has(guide), guide)
    assert.doesNotMatch(links.get(guide)!, /<code>|def9 /, guide)
  }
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

test("agents can read every page as Markdown", () => {
  const index = read("llms.txt")
  for (const url of docs) {
    const file = `/llms.mdx${url}.md`
    assert.ok(index.includes(file), `llms.txt doesn't list ${file}`)
    assert.match(read(file), /^# /)
  }
  assert.match(read("llms.mdx/docs/waitlist.md"), /defineContract\(/)
})

test("the search index covers every page", () => {
  const index = read("api/search")
  for (const url of docs) assert.ok(index.includes(`"${url}"`), url)
})

test("sidebar expands the group containing the active page", () => {
  for (const [url, group] of [
    ["/docs/architecture", "Fundamentals"],
    ["/docs/auth", "Identity"],
    ["/docs/client/react", "Integrations"],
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
