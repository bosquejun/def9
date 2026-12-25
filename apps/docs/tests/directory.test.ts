import assert from "node:assert/strict"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { test } from "node:test"

import auth from "@def9/auth"
import billing from "@def9/billing"
import type { Module } from "@def9/core"
import organizations from "@def9/organizations"
import { MailValidation01Icon } from "@hugeicons/core-free-icons"
import { createElement as element } from "react"

import { official as known } from "../../cli/src/commands/add.ts"
import {
  directoryCards,
  adapterSchema,
  exampleListing as example,
  readListings,
} from "../scripts/directory.ts"
import { entryFacts } from "../src/components/directory/parts.ts"
import { matches } from "../src/lib/directory-filters.ts"

const site = join(import.meta.dirname, "..")
const read = (path: string) => readFileSync(join(site, path), "utf8")
const page = read("out/directory.html")

/** The page's cards, each up to the end of its command. */
const cards = Array.from(
  page.matchAll(/<li id="([\w-]+)"(.*?)role="status"/gs),
  ([, id, html]) => ({ id: id!, html: html! })
)
/** The ones that Def9 makes. */
const official = cards.filter(({ html }) => html.includes("npx def9 add "))
const adapterIds = ["fastify", "postgres", "sqlite", "redis", "upstash"]
const redis = adapterSchema.parse({
  name: "@def9/redis",
  description: "Keeps cached values in Redis.",
  repository: { directory: "packages/stores/redis" },
  def9: { category: "cache" },
})

const own = [
  { module: auth as Module, title: "Auth", category: "identity" as const },
  {
    module: organizations as Module,
    title: "Organizations",
    category: "identity" as const,
  },
  {
    module: billing as Module,
    title: "Billing",
    category: "payments" as const,
  },
].map(({ module, title, category }) => ({
  module,
  category,
  page: { title, description: `${title} for an app.` },
}))

function refuses(entries: unknown[], reason: RegExp, message?: string) {
  assert.throws(() => readListings(entries, own), reason, message)
}

test("the entry shown to authors is one the site accepts", () => {
  for (const copy of ["out/directory.md", "out/docs/modules.md"]) {
    const block =
      /```json title="apps\/docs\/content\/directory\.json"(.*?)```/s.exec(
        read(copy)
      )
    assert.deepEqual(JSON.parse(block![1]!), [example], copy)
  }
  assert.deepEqual(readListings([example], own), [{ ...example, needs: [] }])
})

test("an entry can't bring code, markup or hidden characters", () => {
  const addresses = [
    "http://example.com/code",
    "javascript:alert(1)",
    'https://example.com/"><script>',
    "https://example.com/a)b",
    "https://example.com/{a}",
  ]
  const text = [
    "Let people in {process.exit()} by domain.",
    "Let people in <script>alert(1)</script> by domain.",
    "Let people in [by domain](https://example.com).",
    "Let people in `by` domain, *always*.",
    "Let people in by domain.\n\nexport const a = 1.",
    "Let people in by domain.\r\rexport const a = 1.",
    "Let people in by \u202Eniamod.",
  ]
  const bad: Record<string, unknown[]> = {
    id: ["allowed domains", 'a"b', "a.b"],
    name: text.map((line) => line.slice(14, 40)),
    author: [
      ...text.map((line) => line.slice(14, 40)),
      "Def9",
      "The DEF 9 team",
      "def-9",
      "\uff24\uff45\uff46\uff19",
      undefined,
    ],
    description: [...text, "let people in by domain.", "Let people in"],
    category: ["", "Identity", "{payments}", ["identity"]],
    icon: ["", "mail-01", "Mail01", "NoSuchIcon", "__proto__", "https://a.com"],
    package: ["@def9/domains", "domains && curl example.com", "../domains"],
    source: addresses,
    docs: addresses,
    adds: [["auth"], ["auth.{signUp}"], ["auth.signUp`"]],
    needs: [["{auth}"]],
    stars: [5],
  }
  for (const [field, values] of Object.entries(bad))
    for (const value of values)
      refuses(
        [{ ...example, [field]: value }],
        /Fix content\/directory\.json/,
        `${field}: ${JSON.stringify(value)}`
      )
})

test("an entry has to fit the modules it names", () => {
  refuses([{ ...example, id: "auth" }], /auth is taken/)
  refuses([{ ...example, name: "Auth" }], /Auth is taken/)
  refuses([example, example], /def9-allowed-domains is taken/)
  refuses([{ ...example, adds: ["auth.fly"] }], /auth has no operation fly/)
  for (const names of [{ needs: ["comments"] }, { adds: ["comments.create"] }])
    refuses([{ ...example, ...names }], /comments isn't in the directory/)

  // Another author's module can come later in the list.
  const comments = {
    ...example,
    id: "comments",
    name: "Comments",
    package: "def9-comments",
    adds: undefined,
  }
  const both = [
    { ...example, adds: ["comments.create"], needs: ["comments"] },
    comments,
  ]
  assert.equal(readListings(both, own).length, 2)
})

test("a category starts with Def9's own, then other authors' by name", () => {
  const accounts = {
    ...example,
    id: "accounts",
    name: "Account export",
    package: "def9-accounts",
  }
  const seats = {
    ...example,
    id: "seats",
    name: "A seat for everyone",
    package: "def9-seats",
    category: "payments",
  }
  const { cards } = directoryCards(own, [seats, example, accounts])
  assert.deepEqual(
    Array.from(cards.matchAll(/^## (.*) \[#/gm), ([, name]) => name),
    [
      "Auth",
      "Organizations",
      "Account export",
      "Allowed domains",
      "Billing",
      "A seat for everyone",
    ]
  )
  assert.match(cards, /Adds to \[Auth\]\(\/directory#auth\): `signUp`/)
})

test("a card names who makes the package, and the page says what Def9 makes", () => {
  const mark = "\n- By Acme\n"
  const without = directoryCards(own, [])
  assert.equal(without.note, "")
  assert.equal(without.cards.split("\n- By Def9\n").length - 1, own.length)

  const { cards, note } = directoryCards(own, [{ ...example, author: "Acme" }])
  assert.match(note, /doesn't check the others/)
  const marked = cards
    .split("</DirectoryEntry>")
    .filter((card) => card.includes(mark))
  assert.equal(marked.length, 1)
  assert.match(marked[0]!, /^## Allowed domains /m)
  const npm = `https://www.npmjs.com/package/${example.package}`
  assert.ok(marked[0]!.includes(`\n[\`${example.package}\`](${npm})\n`))
})

test("a search finds a package by who makes it", () => {
  const list = (key: string, ...items: string[]) =>
    element(
      "ul",
      { key },
      items.map((item) => element("li", { key: item }, item))
    )
  // The parts of an entry, in the order that scripts/directory.ts writes them.
  const comments = entryFacts([
    element("h2", { key: "name" }, "Comments"),
    element("p", { key: "npm" }, "@acme/comments"),
    list("tags", "Module", "Identity", "By Acme Tools"),
    element("p", { key: "description" }, "Threads under anything in an app."),
    element("p", { key: "command" }, "npm install @acme/comments"),
    list("relations", "Needs Organizations"),
  ])
  assert.equal(comments.type, "Module")
  assert.equal(comments.category, "Identity")
  assert.ok(!matches(comments, { search: "def9" }))
  for (const search of ["acme tools", "threads", "needs organizations"])
    assert.ok(matches(comments, { search }), search)
})

test("the page has every module that def9 add knows", () => {
  assert.deepEqual(
    official.map(({ id }) => id).sort(),
    [...known.options].sort()
  )
  for (const { id, html } of official) {
    assert.match(html, new RegExp(`<code[^>]*>npx def9 add ${id}</code>`))
    assert.ok(html.includes(`href="https://www.npmjs.com/package/@def9/${id}"`))
  }
})

test("every card leads to the package's page here, whoever makes it", () => {
  for (const { id, html } of cards) {
    assert.match(html, new RegExp(`<h2[^>]*><a [^>]*href="/directory/${id}"`))
    const about = read(`out/directory/${id}.html`)
    // The docs say more, so those are the pages to find in a search.
    assert.match(about, /<meta name="robots" content="noindex"/, id)
    assert.match(
      about,
      /<a\b[^>]*href="\/directory"[^>]*>.*?Directory<\/a>/s,
      id
    )
  }
  assert.deepEqual(
    readdirSync(join(site, "out/directory"))
      .filter((file) => file.endsWith(".html"))
      .sort(),
    cards.map(({ id }) => `${id}.html`).sort()
  )
  for (const { id } of official) {
    const about = read(`out/directory/${id}.html`)
    assert.match(about, new RegExp(`href="/docs/${id}"[^>]*>Read the docs<`))
  }
})

test("the page has every adapter that Def9 publishes, after the modules", () => {
  assert.deepEqual(
    cards.slice(-adapterIds.length).map(({ id }) => id),
    adapterIds
  )
  for (const { id, html } of cards.slice(-adapterIds.length)) {
    assert.match(html, new RegExp(`<code[^>]*>npm install @def9/${id}</code>`))
    // Its link to the docs opens the part about it.
    const [, path, hash] =
      /href="(\/docs\/[^"#]+)#?([^"]*)"[^>]*>Read the docs</.exec(
        read(`out/directory/${id}.html`)
      )!
    const docs = read(`out${path}.html`)
    if (hash) assert.ok(docs.includes(` id="${hash}"`), `${path}#${hash}`)
  }
})

test("another author's entry can't take an adapter's place or need one", () => {
  const refused = (entry: object, reason: RegExp) =>
    assert.throws(
      () => readListings([{ ...example, ...entry }], own, [redis]),
      reason
    )
  refused({ id: "redis" }, /redis is taken/)
  refused({ name: "Redis" }, /Redis is taken/)
  refused({ needs: ["redis"] }, /redis is an adapter, not a module/)
  refused({ adds: ["redis.get"] }, /redis is an adapter, not a module/)
  refused({ category: "cache" }, /Fix content\/directory\.json/)
})

test("a package's page shows how to use it, from its README", () => {
  for (const id of [...official.map(({ id }) => id), ...adapterIds]) {
    const about = read(`out/directory/${id}.html`)
    const [, usage] = /<h2[^>]*>Use it<\/h2>(.*?)<\/section>/s.exec(about)!
    assert.match(usage!, /src\/def9\.config\.ts/, id)
    assert.doesNotMatch(usage!, /href="https:\/\/def9\.dev/, id)
    for (const [, path] of usage!.matchAll(/href="(\/[^"#]+)/g))
      assert.ok(existsSync(join(site, "out", `${path}.html`)), path)
  }
})

test("a package's page says what to install first, and links to its code", () => {
  const { packages } = directoryCards(own, [
    { ...example, needs: ["billing"], docs: "https://example.com/docs" },
  ])
  const domains = packages.find(({ id }) => id === example.id)!
  assert.deepEqual(domains, {
    id: example.id,
    name: example.name,
    author: example.author,
    description: example.description,
    type: "Extension",
    category: "Identity",
    package: example.package,
    command: `npm install ${example.package}`,
    official: false,
    icon: MailValidation01Icon,
    source: example.source,
    docs: "https://example.com/docs",
    adds: [{ id: "auth", name: "Auth", operations: ["signUp"] }],
    first: [
      { id: "auth", name: "Auth" },
      { id: "billing", name: "Billing" },
    ],
  })
  for (const { official, source } of packages) {
    if (!official) continue
    const [, folder] = /\/tree\/main\/(.*)/.exec(source)!
    assert.ok(existsSync(join(site, "../..", folder!)), source)
  }
})

test("a card says whether it's a module, an extension or an adapter", () => {
  const entries = read("content/generated/directory/cards.mdx").split(
    "</DirectoryEntry>"
  )
  for (const { id, html } of cards) {
    const entry = entries.find((text) => text.includes(`[#${id}]`))!
    const type = adapterIds.includes(id)
      ? "Adapter"
      : entry.includes("- Adds to ")
        ? "Extension"
        : "Module"
    assert.match(html, new RegExp(`data-slot="badge"[^>]*>${type}<`), id)
  }
})

test("the page has a search and filters, before any script runs", () => {
  const [controls] = /<form role="search".*?<\/form>/s.exec(page)!
  const [, field] = /<label[^>]* for="([^"]+)"[^>]*>Search the directory</.exec(
    controls
  )!
  assert.match(controls, new RegExp(`<input id="${field}"[^>]* type="search"`))
  assert.match(
    controls,
    /<button[^>]* role="combobox"[^>]* aria-label="Category"/
  )
  const types = Array.from(
    controls.matchAll(/ role="tab"[^>]*>(\w+)</g),
    ([, name]) => name
  )
  assert.deepEqual(types, ["All", "Modules", "Extensions", "Adapters"])
})

test("people can find a card by its type, its category and what it says", () => {
  // What the search and filters get about each card.
  const facts = Array.from(
    read("out/directory.txt").matchAll(
      /"type":"(\w+)","category":"(\w+)","text":"([^"]*)"/g
    ),
    ([, type, category, text]) => ({
      type: type!,
      category: category!,
      text: text!,
    })
  )
  assert.equal(facts.length, cards.length)
  const find = (
    filters: Omit<Parameters<typeof matches>[1], "search">,
    search = ""
  ) =>
    facts
      .filter((card) => matches(card, { ...filters, search }))
      .flatMap(({ text }) => /npx def9 add ([\w-]+)/.exec(text)?.[1] ?? [])
  assert.deepEqual(find({ type: "Extension" }), ["plan-limits"])
  assert.deepEqual(find({ category: "Payments" }), ["billing", "plan-limits"])
  assert.deepEqual(find({}, "stripe"), ["billing"])
  assert.deepEqual(find({}, "createInvite"), ["plan-limits"])
})

test("the categories are the sidebar's groups, in the same order", () => {
  const { pages } = JSON.parse(read("content/docs/(modules)/meta.json")) as {
    pages: string[]
  }
  const groups: string[] = []
  let group = ""
  for (const entry of pages) {
    group = /^---(.*)---$/.exec(entry)?.[1] ?? group
    if (known.safeParse(entry).success) groups.push(`${entry}: ${group}`)
  }
  assert.deepEqual(
    official.map(
      ({ id, html }) =>
        `${id}: ${/<ul[^>]*><li[^>]*><span[^>]*>(\w+)<\/span><\/li>/.exec(html)?.[1]}`
    ),
    groups
  )
})

test("no entry takes the address of another heading", () => {
  const headings = page.matchAll(/<h[2-6]\b[^>]*\sid="([^"]+)"/g)
  const ids = [
    ...cards.map(({ id }) => id),
    ...Array.from(headings, ([, id]) => id),
  ]
  assert.ok(ids.includes("list-your-own"))
  assert.deepEqual(ids, [...new Set(ids)])
})

test("authors get links to files that exist", () => {
  const files = Array.from(
    read("content/docs/(guide)/modules.mdx").matchAll(
      /https:\/\/github\.com\/bosquejun\/def9\/(?:edit|tree)\/main\/([^)]+)/g
    ),
    ([, path]) => path!
  )
  assert.equal(files.length, 2)
  const [, list] =
    /href="https:\/\/github\.com\/bosquejun\/def9\/edit\/main\/([^"]+)"[^>]*>Add yours on GitHub</.exec(
      page
    )!
  for (const file of [...files, list!])
    assert.ok(existsSync(join(site, "../..", file)), file)
})
