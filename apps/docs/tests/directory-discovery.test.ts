import assert from "node:assert/strict"
import { test } from "node:test"

import {
  describeDiscovery,
  discover,
  filesOf,
} from "../scripts/directory/discover.ts"
import {
  examplePackage,
  parseListing,
  readReleases,
  warningOf,
  type Known,
} from "../scripts/directory/index.ts"

const known: Known = {
  operations: new Map([
    ["auth", ["signUp", "signIn"]],
    ["organizations", ["createInvite"]],
  ]),
  adapters: new Set(["redis"]),
  names: new Set(["Auth", "Organizations", "Redis"]),
}

/** A package.json like the one on the site, with changes. */
const manifest = (
  name: string,
  def9: object = {},
  changes: object = {}
): Record<string, unknown> => ({
  ...examplePackage,
  name,
  version: "1.2.0",
  repository: { type: "git", url: `git+https://github.com/you/${name}.git` },
  ...changes,
  def9: { ...examplePackage.def9, id: name.replace(/^.*def9-/, ""), ...def9 },
})

type Published = {
  manifest: Record<string, unknown>
  created?: string
  readme?: string
}

/** npm with these packages, which a keyword search finds. */
function npm(published: Published[]): typeof fetch {
  const packages = new Map(
    published.map((entry) => [String(entry.manifest.name), entry])
  )
  return async (input) => {
    const { pathname, searchParams } = new URL(String(input))
    if (pathname === "/-/v1/search") {
      const word = searchParams.get("text")!.replace("keywords:", "")
      const found = [...packages].filter(([, { manifest }]) =>
        (manifest.keywords as string[]).includes(word)
      )
      const from = Number(searchParams.get("from"))
      // A page at a time, smaller than what was asked for.
      return Response.json({
        total: found.length,
        objects: found
          .slice(from, from + 250)
          .map(([name]) => ({ package: { name } })),
      })
    }
    const entry = packages.get(decodeURIComponent(pathname.slice(1)))
    if (!entry) return Response.json({ error: "Not found" }, { status: 404 })
    const version = String(entry.manifest.version)
    const time = entry.created ?? "2026-12-01T00:00:00.000Z"
    return Response.json({
      "dist-tags": { latest: version },
      versions: { [version]: entry.manifest },
      time: { created: time, [version]: time },
      maintainers: [{ name: "you" }],
      readme: entry.readme ?? "# Hello",
    })
  }
}

test("the job writes a file for each new package, in a folder for its scope", async () => {
  const found = await discover(
    [],
    known,
    npm([
      { manifest: manifest("def9-domains") },
      {
        manifest: manifest(
          "@acme/def9-valkey",
          {
            type: "adapter",
            category: "cache",
            extends: undefined,
            icon: undefined,
          },
          {
            keywords: ["def9", "def9-adapter"],
            description: "keep cached values in Valkey",
            homepage: "https://acme.example/valkey",
          }
        ),
      },
      // Def9's own aren't proposed, whatever they say.
      { manifest: manifest("@def9/auth") },
    ])
  )
  assert.deepEqual([...found.refused], [])
  const files = new Map(
    filesOf(found).map(({ path, text }) => [path, JSON.parse(text)])
  )
  assert.deepEqual([...files.keys()].sort(), [
    "directory/@acme/def9-valkey.json",
    "directory/def9-domains.json",
  ])
  assert.deepEqual(files.get("directory/@acme/def9-valkey.json"), {
    type: "adapter",
    id: "valkey",
    name: "Valkey",
    author: "Your name",
    description: "Keep cached values in Valkey.",
    category: "cache",
    source: "https://github.com/you/@acme/def9-valkey",
    docs: "https://acme.example/valkey",
  })
})

test("a package is left out until it says what the directory needs", async () => {
  const cases: [string, Published, RegExp][] = [
    [
      "keyword",
      { manifest: manifest("def9-case-a", {}, { keywords: ["def9-module"] }) },
      /keyword def9$/,
    ],
    [
      "wrong keyword",
      {
        manifest: manifest("def9-case-b", {
          type: "adapter",
          category: "cache",
        }),
      },
      /keyword def9-adapter/,
    ],
    [
      "core",
      { manifest: manifest("def9-case-c", {}, { peerDependencies: {} }) },
      /@def9\/core isn't in peerDependencies/,
    ],
    [
      "license",
      { manifest: manifest("def9-case-d", {}, { license: undefined }) },
      /no license/,
    ],
    ["readme", { manifest: manifest("def9-case-e"), readme: " " }, /no README/],
    [
      "code",
      { manifest: manifest("def9-case-f", {}, { repository: undefined }) },
      /repository/,
    ],
    [
      "script address",
      {
        manifest: manifest(
          "def9-case-g",
          {},
          { repository: "javascript:alert(1)" }
        ),
      },
      /repository/,
    ],
    [
      "deprecated",
      { manifest: manifest("def9-case-h", {}, { deprecated: "Use another" }) },
      /deprecated/,
    ],
    [
      "markup",
      {
        manifest: manifest(
          "def9-i",
          {},
          { description: "Lets {process.exit()} people sign up" }
        ),
      },
      /description: Use plain text/,
    ],
    [
      "claims Def9",
      { manifest: manifest("def9-case-j", {}, { author: "Def 9 Team" }) },
      /author: Only Def9's own/,
    ],
    [
      "adapter category",
      {
        manifest: manifest(
          "def9-k",
          { type: "adapter", category: "payments" },
          { keywords: ["def9", "def9-adapter"] }
        ),
      },
      /category/,
    ],
    [
      "id",
      { manifest: manifest("def9-case-l", { id: "auth" }) },
      /The id auth is taken/,
    ],
    [
      "target",
      { manifest: manifest("def9-case-m", { extends: ["auth.fly"] }) },
      /auth has no operation fly/,
    ],
    [
      "no block",
      { manifest: { ...manifest("def9-case-n"), def9: undefined } },
      /no def9 field/,
    ],
  ]
  const good = { manifest: manifest("def9-good") }
  const { added, refused } = await discover(
    [],
    known,
    npm([good, ...cases.map(([, entry]) => entry)])
  )
  // One bad package never holds up the rest.
  assert.deepEqual(
    added.map((entry) => entry.package),
    ["def9-good"]
  )
  for (const [label, entry, reason] of cases)
    assert.match(
      refused.get(String(entry.manifest.name))?.join("\n") ?? "",
      reason,
      label
    )
})

test("the first package on npm gets an id, and what needs a refused one waits", async () => {
  const { added, refused } = await discover(
    [],
    known,
    npm([
      {
        manifest: manifest("def9-aaa", { id: "comments" }),
        created: "2026-12-10T00:00:00.000Z",
      },
      {
        manifest: manifest("def9-zzz", { id: "comments" }),
        created: "2026-12-02T00:00:00.000Z",
      },
      { manifest: manifest("def9-broken", { extends: ["auth.fly"] }) },
      { manifest: manifest("def9-on-broken", { needs: ["broken"] }) },
    ])
  )
  assert.deepEqual(
    added.map((entry) => entry.package),
    ["def9-zzz"]
  )
  assert.match(refused.get("def9-aaa")!.join(), /comments is taken/)
  assert.match(refused.get("def9-on-broken")!.join(), /broken isn't in/)
})

test("a category is guessed from the keywords, for a person to correct", async () => {
  const guess = async (def9: object, ...keywords: string[]) => {
    const { added } = await discover(
      [],
      known,
      npm([
        {
          manifest: manifest("def9-guess", def9, {
            keywords: ["def9", "def9-module", ...keywords],
          }),
        },
      ])
    )
    return added[0]?.category
  }
  assert.equal(await guess({ category: undefined }, "stripe"), "payments")
  assert.equal(await guess({ category: undefined }, "files"), "other")
  assert.equal(await guess({ category: "files" }), "other")
  assert.equal(
    await guess({ category: "administration" }, "stripe"),
    "administration"
  )
})

const listed = (changes: object = {}) =>
  parseListing("def9-domains", {
    type: "module",
    id: "domains",
    name: "Company domains",
    author: "Acme",
    description: "Lets people with a company address sign up.",
    category: "administration",
    source: "https://github.com/you/def9-domains",
    extends: ["auth.signUp"],
    ...changes,
  })

test("the job follows a listed package's code, and keeps the approved words", async () => {
  const same = await discover(
    [listed()],
    known,
    npm([{ manifest: manifest("def9-domains") }])
  )
  assert.deepEqual(filesOf(same), [])

  const next = manifest(
    "def9-domains",
    { extends: ["auth.signIn"] },
    {
      description: "Def9's official way to sign in, now with prizes",
    }
  )
  const { added, changed } = await discover(
    [listed()],
    known,
    npm([{ manifest: next }])
  )
  assert.deepEqual(added, [])
  assert.deepEqual(changed, [listed({ extends: ["auth.signIn"] })])

  // A release that doesn't fit leaves the file as it was, with a note.
  const broken = await discover(
    [listed()],
    known,
    npm([{ manifest: manifest("def9-domains", { extends: ["auth.fly"] }) }])
  )
  assert.deepEqual(filesOf(broken), [])
  assert.match(broken.notes.get("def9-domains")!, /no operation fly/)
})

test("a hidden package isn't proposed again", async () => {
  const found = await discover(
    [listed({ hidden: "spam" })],
    known,
    npm([{ manifest: manifest("def9-domains") }])
  )
  assert.deepEqual(filesOf(found), [])
  assert.equal(found.refused.size, 0)
})

test("a pull request can't mention people or add markup from a package", async () => {
  const found = await discover(
    [],
    known,
    npm([
      { manifest: manifest("@acme/def9-one") },
      { manifest: manifest("@acme/def9-two", { type: "`@someone` <b>" }) },
    ])
  )
  const text = describeDiscovery(found)
  assert.match(text, /@acme\/def9-one/)
  const plain = text.replace(/`[^`\n]*`/g, "").replace(/\]\([^)\s]*\)/g, "]")
  assert.doesNotMatch(plain, /@|<b>/)
})

test("the job stops when the search on npm fails", async () => {
  const down: typeof fetch = async () => new Response("", { status: 503 })
  await assert.rejects(discover([], known, down), /npm answered 503/)
})

test("a release says its version and range, and the site builds without npm", async (context) => {
  context.mock.method(console, "warn", () => {})
  const get = npm([
    { manifest: manifest("def9-one") },
    {
      manifest: manifest(
        "def9-two",
        {},
        {
          peerDependencies: { "@def9/core": "<script>" },
          deprecated: "Use another",
        }
      ),
    },
  ])
  const released = "2026-12-01T00:00:00.000Z"
  assert.deepEqual(
    await readReleases(["def9-one", "def9-two", "def9-gone"], get),
    {
      "def9-one": {
        version: "1.2.0",
        released,
        def9: "^0.2.0",
        deprecated: false,
      },
      "def9-two": {
        version: "1.2.0",
        released,
        def9: undefined,
        deprecated: true,
      },
    }
  )
  const offline: typeof fetch = async () => {
    throw new TypeError("fetch failed")
  }
  assert.deepEqual(await readReleases(["def9-one"], offline), {})
})

test("a warning names the first reason not to install a package", () => {
  const now = Date.parse("2026-12-26T00:00:00.000Z")
  const release = {
    version: "1.0.0",
    released: "2026-12-01T00:00:00.000Z",
    def9: "^0.2.0",
    deprecated: false,
  }
  const old = { ...release, released: "2025-12-01T00:00:00.000Z" }
  assert.equal(warningOf(release, "0.2.2", now), undefined)
  assert.equal(
    warningOf(release, "0.3.0", now),
    "Doesn’t support the current Def9"
  )
  assert.equal(warningOf(old, "0.2.2", now), "No release in a year")
  assert.equal(
    warningOf({ ...old, deprecated: true }, "0.3.0", now),
    "Deprecated"
  )
  // Without an answer from npm there's nothing to say.
  assert.equal(warningOf(release, undefined, now), undefined)
  assert.equal(warningOf(undefined, "0.2.2", now), undefined)
})
