// Writes the cards at /directory. Def9's modules and adapters describe
// themselves, in their code, package.json and docs. Everyone else's packages
// come from the directory/ folder, which the weekly job proposes files for.
import type { Module } from "@def9/core"
import type { IconData } from "@def9/ui/components/icon"

import type { DirectoryPackage } from "../../src/lib/directory.ts"
import { adapterDetails, packageIcons } from "../../src/lib/modules.ts"
import {
  appName,
  directoryRoute,
  docsRoute,
  githubUrl,
} from "../../src/lib/shared.ts"
import { operationsOf, place, visibleListings, type Known } from "./listings.ts"
import {
  categories,
  icons,
  type Category,
  type Listing,
  type OwnManifest,
} from "./schemas.ts"

const code = (text: string) => `\`${text}\``
const and = new Intl.ListFormat("en-GB")

/** What an entry on the page says, whoever made the package. */
type Entry = Omit<Listing, "icon" | "type" | "extends" | "hidden"> & {
  type: DirectoryPackage["type"]
  /** The operations it adds to, which its file calls `extends`. */
  adds: string[]
  icon?: IconData | undefined
  command: string
  /** Whether Def9 makes it. */
  official: boolean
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
export type OwnAdapter = OwnManifest & { def9: { type: "adapter" } }

function adapterEntry(adapter: OwnAdapter): Entry {
  const { id } = adapter.def9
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
  category: Category
}

/** What Def9's own packages already take, and what others can extend. */
export function knownFrom(own: OwnModule[], adapters: OwnAdapter[]): Known {
  return {
    operations: new Map(
      own.map(({ module }) => [module.id, operationsOf(module)])
    ),
    adapters: new Set(adapters.map(({ def9 }) => def9.id)),
    names: new Set([
      ...own.map(({ page }) => page.title),
      ...adapters.map((adapter) => adapterEntry(adapter).name),
    ]),
  }
}

/** Another author's package, as its file describes it. */
function listedEntry(listing: Listing): Entry {
  const { type, extends: adds, icon } = listing
  return {
    id: listing.id,
    name: listing.name,
    author: listing.author,
    description: listing.description,
    category: listing.category,
    package: listing.package,
    source: listing.source,
    docs: listing.docs,
    needs: listing.needs,
    adds,
    type: type === "adapter" ? "Adapter" : typeOf(adds),
    icon: icon ? icons.get(icon) : undefined,
    command: `npm install ${listing.package}`,
    official: false,
  }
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
function entryText(
  entry: Entry,
  names: ReadonlyMap<string, string>,
  warning?: string
) {
  // To the entry in the same Markdown, whose copy in the core has no more pages.
  const link = (id: string) => `[${names.get(id)}](${directoryRoute}#${id})`
  const places = placesOf(entry)

  const facts: string[] = warning ? [warning] : []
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
  listings: readonly Listing[],
  adapters: OwnAdapter[] = [],
  /** The packages to warn about, by name, which go after the others. */
  warnings: Readonly<Record<string, string>> = {}
) {
  const last = ({ package: name }: Entry) => Number(name in warnings)
  const others = visibleListings(listings, knownFrom(own, adapters))
    .map(listedEntry)
    .sort((a, b) => last(a) - last(b) || a.name.localeCompare(b.name, "en"))
  // This keeps the order inside a category, so each starts with Def9's own.
  const order = ({ category }: Entry) => categories.indexOf(category)
  const entries = [
    ...own.map(ownEntry),
    ...adapters.map(adapterEntry),
    ...others,
  ].sort((a, b) => order(a) - order(b))
  const names = new Map(entries.map(({ id, name }) => [id, name]))
  return {
    cards: entries
      .map((entry) => entryText(entry, names, warnings[entry.package]))
      .join("\n\n"),
    note: others.length ? othersNote : "",
    packages: entries.map((entry) => entryPage(entry, names)),
  }
}
