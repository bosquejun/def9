// Writes the cards at /directory. Def9's modules and adapters describe
// themselves, in their code, package.json and docs. Everyone else's modules
// come from content/directory.json, which people add to with a pull request.
import type { Module } from "@def9/core"
import { listOperations } from "@def9/core/adapters"
import type { IconData } from "@def9/ui/components/icon"
import * as hugeicons from "@hugeicons/core-free-icons"
import { z } from "zod"

import type { DirectoryPackage } from "../src/lib/directory.ts"
import { adapterDetails, packageIcons } from "../src/lib/modules.ts"
import {
  appName,
  directoryRoute,
  docsRoute,
  githubUrl,
} from "../src/lib/shared.ts"

/**
 * A sentence that ends up in MDX, which runs what it finds in braces and tags.
 * It comes from strangers, so nothing that MDX or Markdown reads gets through,
 * and no hidden character that shows a reviewer something else.
 */
const sentence = z
  .string()
  .regex(
    /^[^\p{C}\p{Zl}\p{Zp}<>{}[\]`*_\\|#~]+$/u,
    "Use plain text, without Markdown or code"
  )
  .regex(/^\p{Lu}.*\.$/u, "Write a sentence, from a capital to a period")

const address = z
  .url({ protocol: /^https$/, error: "Use an address that starts with https" })
  .regex(/^[\w:/.@%#?=&~+-]+$/, "Encode the special characters in this address")

const moduleId = z
  .string()
  .regex(/^[A-Za-z0-9_-]+$/, "Use the id of a module, such as audit-log")

/** Every free icon by name, such as Mail01Icon. Each has other names as well. */
const icons = new Map<string, IconData>(
  Object.entries(hugeicons).filter(([name]) => name.endsWith("Icon"))
)

const code = (text: string) => `\`${text}\``
const and = new Intl.ListFormat("en-GB")
const or = new Intl.ListFormat("en-GB", { type: "disjunction" })

/** What a module can be for. The cards go in this order, like the sidebar. */
const categorySchema = z.enum(["identity", "payments", "administration"])

/** What an adapter connects an app to. These cards go after the modules. */
const connectionSchema = z.enum(["server", "database", "cache"])

/** A name that people read, so it can't have markup or hidden characters. */
const label = z
  .string()
  .max(30)
  .regex(
    /^[\p{L}\p{N}][\p{L}\p{N} .'&+-]+$/u,
    "Use letters, numbers and spaces, or any of . ' & + -"
  )

/** What a module says about itself without running, in its package.json. */
export const manifestSchema = z.object({
  def9: z.object({ category: categorySchema }),
})

/** The same for an adapter, which has no page or code to say more. */
export const adapterSchema = z.object({
  name: z.string(),
  description: sentence,
  repository: z.object({ directory: z.string() }),
  def9: z.object({ category: connectionSchema }),
})

/** One package from another author, as content/directory.json has it. */
export const listingSchema = z.strictObject({
  id: moduleId.describe("The `id` in its `defineModule()`"),
  name: label.describe("What people call it, in at most 30 characters"),
  author: label
    // Written in any way, such as DEF9, Def 9 or full-width letters.
    .refine((name) => !/def[^\p{L}\p{N}]*9/iu.test(name.normalize("NFKC")), {
      error: "Only Def9's own packages can say they're by Def9",
    })
    .describe(
      'Who makes it, in at most 30 characters: you or your company, as the account with its code shows. Its card says "By" and this name'
    ),
  description: sentence
    .min(20)
    .max(120)
    .describe(
      "What it does for an app, as one sentence of 20 to 120 characters"
    ),
  category: categorySchema.describe(
    `What it's for: ${or.format(categorySchema.options.map(code))}. If none fits, suggest another in your pull request`
  ),
  icon: z
    .string()
    .refine((name) => icons.has(name), {
      error: "Use the name of a free Hugeicons icon, such as Mail01Icon",
    })
    .optional()
    .describe(
      "What's drawn on its piece: a [free Hugeicons icon](https://hugeicons.com/icons), by its name in `@hugeicons/core-free-icons`, such as `Mail01Icon`. Without one, the piece is plain"
    ),
  package: z
    .string()
    .regex(/^(?:@[a-z0-9][\w.-]*\/)?[a-z0-9][\w.-]*$/, "Use its name on npm")
    .refine((name) => !name.startsWith("@def9/"), {
      error: "Only Def9 publishes packages under @def9",
    })
    .describe("Its name on npm"),
  source: address.describe("Where people can read its code"),
  docs: address
    .optional()
    .describe("Its own docs, which its page in the directory links to"),
  adds: z
    .array(
      z
        .string()
        .regex(
          /^[\w-]+(?:\.[\w-]+){1,2}$/,
          "Name a module and its operation, such as organizations.createInvite"
        )
    )
    .default([])
    .describe(
      "The operations an extension adds to, such as `organizations.createInvite`"
    ),
  needs: z
    .array(moduleId)
    .default([])
    .describe("Other modules it can't work without"),
})

export type Listing = z.infer<typeof listingSchema>

/** The entry that the site shows to authors. No such package exists. */
export const exampleListing: z.input<typeof listingSchema> = {
  id: "allowed-domains",
  name: "Allowed domains",
  author: "Your name",
  description: "Only lets people with your company's email sign up.",
  category: "identity",
  icon: "MailValidation01Icon",
  package: "def9-allowed-domains",
  source: "https://github.com/you/def9-allowed-domains",
  adds: ["auth.signUp"],
}

/** What an entry on the page says, whoever made the package. */
type Entry = Omit<Listing, "icon" | "category"> & {
  type: DirectoryPackage["type"]
  category: z.infer<typeof categorySchema | typeof connectionSchema>
  icon?: IconData | undefined
  command: string
  /** Whether Def9 makes it. */
  official: boolean
}

/** The module and the operation in a name such as `organizations.createInvite`. */
function place(target: string) {
  const dot = target.indexOf(".")
  return { module: target.slice(0, dot), operation: target.slice(dot + 1) }
}

/** What a module's own page says about it. */
export type Page = { title: string; description: string }

const typeOf = (adds: readonly string[]) =>
  adds.length ? "Extension" : "Module"

function ownEntry({ module, page, category }: OwnModule): Entry {
  const adds = Object.values(module.adds ?? {}).map(
    ({ module: { id }, operation }) => `${id}.${operation}`
  )
  return {
    id: module.id,
    type: typeOf(adds),
    name: page.title,
    author: appName,
    description: page.description,
    category,
    package: `@def9/${module.id}`,
    docs: `${docsRoute}/${module.id}`,
    source: `${githubUrl}/tree/main/packages/modules/${module.id}`,
    icon: packageIcons[module.id],
    command: `npx def9 add ${module.id}`,
    official: true,
    adds,
    needs: (module.needs ?? []).map(({ id }) => id),
  }
}

/** One of Def9's adapters, from its package.json. */
export type OwnAdapter = z.infer<typeof adapterSchema>

const adapterId = ({ name }: OwnAdapter) => name.replace("@def9/", "")

function adapterEntry(adapter: OwnAdapter): Entry {
  const id = adapterId(adapter)
  const details = adapterDetails[id]
  if (!details) throw new Error(`Add ${id} to adapterDetails`)
  return {
    id,
    type: "Adapter",
    name: details.name,
    author: appName,
    description: adapter.description,
    category: adapter.def9.category,
    package: adapter.name,
    docs: `${docsRoute}/${details.docs}`,
    source: `${githubUrl}/tree/main/${adapter.repository.directory}`,
    icon: details.icon,
    // `def9 add` only knows modules.
    command: `npm install ${adapter.name}`,
    official: true,
    adds: [],
    needs: [],
  }
}

/** One of Def9's own modules, with what its page and package.json say. */
export type OwnModule = {
  module: Module
  page: Page
  category: z.infer<typeof categorySchema>
}

/** The packages in content/directory.json, once they fit Def9's own modules. */
export function readListings(
  input: unknown,
  own: OwnModule[],
  adapters: OwnAdapter[] = []
): Listing[] {
  const connected = adapters.map(adapterEntry)
  const adapterIds = new Set(connected.map(({ id }) => id))
  const operations = new Map(
    own.map(({ module: { id, contract } }) => [
      id,
      listOperations(id, contract).operationNames,
    ])
  )
  const schema = z.array(listingSchema).superRefine((listings, context) => {
    const complain = (path: (string | number)[], message: string) =>
      context.addIssue({ code: "custom", path, message })
    // An app can't have two modules with one id, so neither can this list. An
    // adapter's page has its id in the address too.
    const taken = {
      id: new Set([...operations.keys(), ...adapterIds]),
      name: new Set([
        ...own.map(({ page }) => page.title),
        ...connected.map(({ name }) => name),
      ]),
      package: new Set<string>(),
    }
    listings.forEach((listing, index) => {
      for (const field of ["id", "name", "package"] as const) {
        const value = listing[field]
        if (taken[field].has(value))
          complain([index, field], `${value} is taken`)
        taken[field].add(value)
      }
    })
    listings.forEach(({ adds, needs }, index) => {
      const known = (id: string, path: (string | number)[]) => {
        if (adapterIds.has(id)) {
          complain(path, `${id} is an adapter, not a module`)
          return false
        }
        if (taken.id.has(id)) return true
        complain(path, `${id} isn't in the directory. Add it first`)
      }
      needs.forEach((id, at) => known(id, [index, "needs", at]))
      adds.forEach((target, at) => {
        const { module, operation } = place(target)
        const path = [index, "adds", at]
        // Only Def9's own operations are known here.
        if (
          known(module, path) &&
          operations.get(module)?.includes(operation) === false
        )
          complain(path, `${module} has no operation ${operation}`)
      })
    })
  })
  const { data, error } = schema.safeParse(input)
  if (error)
    throw new Error(`Fix content/directory.json:\n${z.prettifyError(error)}`)
  return data
}

/** The operations an entry adds to, by the module that has them. */
function placesOf({ adds }: Entry) {
  const places = new Map<string, string[]>()
  for (const { module, operation } of adds.map(place))
    places.set(module, [...(places.get(module) ?? []), operation])
  return places
}

const categoryOf = ({ category }: Entry) =>
  category.replace(/^./, (first) => first.toUpperCase())

/** An entry as its own page shows it. */
function entryPage(
  entry: Entry,
  names: ReadonlyMap<string, string>
): DirectoryPackage {
  const { id, name, author, description, package: npm, command } = entry
  const places = placesOf(entry)
  const named = (id: string) => ({ id, name: names.get(id)! })
  return {
    id,
    name,
    author,
    description,
    type: entry.type,
    category: categoryOf(entry),
    package: npm,
    command,
    official: entry.official,
    icon: entry.icon,
    source: entry.source,
    docs: entry.docs,
    adds: [...places].map(([id, operations]) => ({ ...named(id), operations })),
    first: [...new Set([...places.keys(), ...entry.needs])].map(named),
  }
}

/** An entry as Markdown, so search and the page's own copy have it too. */
function entryText(entry: Entry, names: ReadonlyMap<string, string>) {
  // To the entry in the same Markdown, whose copy in the core has no more pages.
  const link = (id: string) => `[${names.get(id)}](${directoryRoute}#${id})`
  const places = placesOf(entry)

  const facts: string[] = []
  for (const [module, operations] of places)
    facts.push(`Adds to ${link(module)}: ${and.format(operations.map(code))}`)
  if (entry.needs.length)
    facts.push(`Needs ${and.format(entry.needs.map(link))}`)

  const [extended] = places.keys()
  const target = extended ? ` addsTo="${extended}"` : ""
  const tags = [entry.type, categoryOf(entry), `By ${entry.author}`]
  const list = (items: string[]) => items.map((item) => `- ${item}`).join("\n")
  const npm = `https://www.npmjs.com/package/${entry.package}`
  return [
    `<DirectoryEntry id="${entry.id}"${target}>`,
    `## ${entry.name} [#${entry.id}]`,
    `[${code(entry.package)}](${npm})`,
    list(tags),
    entry.description,
    code(entry.command),
    ...(facts.length ? [list(facts)] : []),
    "</DirectoryEntry>",
  ].join("\n\n")
}

const othersNote = `<DirectoryNote>

Each card says who makes the package. Def9 only makes the ones by Def9, under \`@def9\` on npm, and doesn't check the others. Each one's page links to its code, so read that before you install it, as with anything from npm. Then [add it to your config](${docsRoute}/modules#install-a-module) yourself, because \`def9 add\` only knows Def9's own.

</DirectoryNote>`

/**
 * Every card on the page, what to know about the ones by other authors, and
 * what each package's own page says.
 */
export function directoryCards(
  own: OwnModule[],
  input: unknown,
  adapters: OwnAdapter[] = []
) {
  const others = readListings(input, own, adapters)
    .map((listing): Entry => ({
      ...listing,
      type: typeOf(listing.adds),
      icon: listing.icon ? icons.get(listing.icon) : undefined,
      command: `npm install ${listing.package}`,
      official: false,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, "en"))
  // This keeps the order inside a category, so each starts with Def9's own.
  const categories: Entry["category"][] = [
    ...categorySchema.options,
    ...connectionSchema.options,
  ]
  const order = ({ category }: Entry) => categories.indexOf(category)
  const entries = [
    ...own.map(ownEntry),
    ...others,
    ...adapters.map(adapterEntry),
  ].sort((a, b) => order(a) - order(b))
  const names = new Map(entries.map(({ id, name }) => [id, name]))
  return {
    cards: entries.map((entry) => entryText(entry, names)).join("\n\n"),
    note: others.length ? othersNote : "",
    packages: entries.map((entry) => entryPage(entry, names)),
  }
}
