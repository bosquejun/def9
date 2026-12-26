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

import { official as commands } from "../../cli/src/commands/add.ts"
import {
  directoryCards,
  examplePackage,
  ownSchema,
  parseListing,
  propose,
  visibleListings,
  type Listing,
  type OwnAdapter,
} from "../scripts/directory/index.ts"
import { knownFrom } from "../scripts/directory/cards.ts"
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
const redis = ownSchema.parse({
  name: "@def9/redis",
  keywords: ["def9", "def9-adapter"],
  description: "Keeps cached values in Redis.",
  repository: { directory: "packages/stores/redis" },
  def9: { type: "adapter", id: "redis", category: "cache" },
}) as OwnAdapter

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

const name = examplePackage.name
/** The file that the package shown to authors gets. */
const file = {
  type: "module",
  id: "allowed-domains",
  name: "Allowed domains",
  author: "Your name",
  description: "Only lets people with your company's email sign up.",
  category: "identity",
  icon: "MailValidation01Icon",
  source: "https://github.com/you/def9-allowed-domains",
  extends: ["auth.signUp"],
}
const listing = (changes: object = {}, npm = name): Listing =>
  parseListing(npm, { ...file, ...changes })
const example = listing()

const known = knownFrom(own, [redis])
const refuses = (listings: Listing[], reason: RegExp) =>
  assert.throws(() => visibleListings(listings, known), reason)

test("the package.json shown to authors is one the job accepts", () => {
  for (const copy of ["out/directory.md", "out/docs/modules.md"]) {
    const block = /```json title="package\.json"(.*?)```/s.exec(read(copy))
    assert.deepEqual(JSON.parse(block![1]!), examplePackage, copy)
  }
  const { listing: proposed, problems } = propose(name, {
    manifest: { ...examplePackage, version: "1.0.0" },
    created: undefined,
    released: undefined,
    publisher: "you",
    readme: "# Allowed domains",
  })
  assert.equal(problems, undefined)
  assert.deepEqual(JSON.parse(JSON.stringify(proposed)), example)
  assert.deepEqual(visibleListings([example], known), [example])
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
    type: ["", "extension", "adapter"],
    category: ["", "Identity", "{payments}", ["identity"], "cache"],
    icon: ["", "mail-01", "Mail01", "NoSuchIcon", "__proto__", "https://a.com"],
    hidden: ["", "because", true],
    source: addresses,
    docs: addresses,
    extends: [["auth"], ["auth.{signUp}"], ["auth.signUp`"]],
    needs: [["{auth}"]],
    stars: [5],
  }
  for (const [field, values] of Object.entries(bad))
    for (const value of values)
      assert.throws(
        () => listing({ [field]: value }),
        /Fix directory\/def9-allowed-domains\.json/,
        `${field}: ${JSON.stringify(value)}`
      )
  for (const npm of ["@def9/domains", "domains && curl a.com", "../domains"])
    assert.throws(() => listing({}, npm), /Fix directory/, npm)
})

test("an entry has to fit the modules it names", () => {
  refuses([listing({ id: "auth" })], /auth is taken/)
  refuses([listing({ name: "Auth" })], /Auth is taken/)
  refuses([example, listing({}, "def9-other")], /allowed-domains is taken/)
  refuses([listing({ extends: ["auth.fly"] })], /auth has no operation fly/)
  for (const names of [
    { needs: ["comments"] },
    { extends: ["comments.create"] },
  ])
    refuses([listing(names)], /comments isn't in the directory/)

  // Another author's module can come later in the list.
  const comments = listing(
    { id: "comments", name: "Comments", extends: [] },
    "def9-comments"
  )
  const both = [
    listing({ extends: ["comments.create"], needs: ["comments"] }),
    comments,
  ]
  assert.equal(visibleListings(both, known).length, 2)
})

test("hiding a package takes the ones that build on it off too", () => {
  const comments = listing(
    { id: "comments", name: "Comments", extends: [], hidden: "harmful" },
    "def9-comments"
  )
  const mentions = listing(
    { id: "mentions", name: "Mentions", extends: ["comments.create"] },
    "def9-mentions"
  )
  const digest = listing(
    { id: "digest", name: "Digest", extends: [], needs: ["mentions"] },
    "def9-digest"
  )
  assert.deepEqual(
    visibleListings([digest, mentions, comments, example], known),
    [example]
  )
  // Someone else can then use its id, and nobody can hide one of Def9's.
  const again = listing(
    { id: "comments", name: "Comments", extends: [] },
    "@acme/comments"
  )
  assert.equal(visibleListings([comments, again, mentions], known).length, 2)
  const copy = listing({ id: "auth", hidden: "impersonation" }, "def9-auth")
  assert.equal(visibleListings([copy, example], known).length, 1)
})

test("a category starts with Def9's own, then other authors' by name", () => {
  const accounts = listing(
    { id: "accounts", name: "Account export" },
    "def9-accounts"
  )
  const old = listing({ id: "aliases", name: "Aliases" }, "def9-aliases")
  const seats = listing(
    { id: "seats", name: "A seat for everyone", category: "payments" },
    "def9-seats"
  )
  const { cards } = directoryCards(own, [seats, old, example, accounts], [], {
    "def9-aliases": "Deprecated",
  })
  assert.deepEqual(
    Array.from(cards.matchAll(/^## (.*) \[#/gm), ([, name]) => name),
    [
      "Auth",
      "Organizations",
      "Account export",
      "Allowed domains",
      // One with a warning goes after the others.
      "Aliases",
      "Billing",
      "A seat for everyone",
    ]
  )
  assert.match(cards, /- Deprecated\n- Adds to/)
  assert.match(cards, /Adds to \[Auth\]\(\/directory#auth\): `signUp`/)
})

test("a card names who makes the package, and the page says what Def9 makes", () => {
  const mark = "\n- By Acme\n"
  const without = directoryCards(own, [])
  assert.equal(without.note, "")
  assert.equal(without.cards.split("\n- By Def9\n").length - 1, own.length)

  const { cards, note } = directoryCards(own, [listing({ author: "Acme" })])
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
  // The parts of an entry, in the order that scripts/directory/cards.ts writes them.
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
    [...commands.options].sort()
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
  refuses([listing({ id: "redis" })], /redis is taken/)
  refuses([listing({ name: "Redis" })], /Redis is taken/)
  refuses([listing({ needs: ["redis"] })], /redis is an adapter, not a module/)
  refuses(
    [listing({ extends: ["redis.get"] })],
    /redis is an adapter, not a module/
  )
})

test("another author's adapter gets a card with its type", () => {
  const valkey = listing(
    {
      type: "adapter",
      id: "valkey",
      name: "Valkey",
      category: "cache",
      extends: [],
    },
    "def9-valkey"
  )
  const { packages } = directoryCards(own, [valkey], [redis])
  assert.deepEqual(
    packages.slice(-2).map(({ id, type, category }) => [id, type, category]),
    [
      ["redis", "Adapter", "Cache"],
      ["valkey", "Adapter", "Cache"],
    ]
  )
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
    listing({ needs: ["billing"], docs: "https://example.com/docs" }),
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
    if (commands.safeParse(entry).success) groups.push(`${entry}: ${group}`)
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
    /href="https:\/\/github\.com\/bosquejun\/def9\/tree\/main\/([^"]+)"[^>]*>See every listed file</.exec(
      page
    )!
  for (const file of [...files, list!])
    assert.ok(existsSync(join(site, "../..", file)), file)
})
