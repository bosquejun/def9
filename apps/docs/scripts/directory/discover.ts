// Decides what the weekly job proposes, from what npm and the folder say.
import { conflictsIn, listingPath, type Known } from "./listings.ts"
import { inBatches, readPackage, searchKeyword } from "./npm.ts"
import { listingText, propose, refresh } from "./proposals.ts"
import { typeKeywords, type Listing } from "./schemas.ts"

export type Discovery = {
  added: Listing[]
  changed: Listing[]
  /** What each package that isn't listed yet has to change first. */
  refused: Map<string, string[]>
  /** Listed packages that someone should look at. */
  notes: Map<string, string>
}

const same = (a: Listing, b: Listing) => listingText(a) === listingText(b)

export async function discover(
  listings: readonly Listing[],
  known: Known,
  get: typeof fetch = fetch
): Promise<Discovery> {
  const files = new Set(listings.map((listing) => listing.package))
  const names = new Set<string>()
  for (const word of Object.values(typeKeywords))
    for (const name of await searchKeyword(word, get))
      if (!files.has(name)) names.add(name)

  const refused = new Map<string, string[]>()
  const notes = new Map<string, string>()
  const proposed: { listing: Listing; created: string }[] = []
  await inBatches([...names], async (name) => {
    try {
      const found = await readPackage(name, get)
      if (!found) return
      const { listing, problems } = propose(name, found)
      if (listing) proposed.push({ listing, created: found.created ?? "9" })
      else refused.set(name, problems)
    } catch {
      refused.set(name, ["npm didn't answer"])
    }
  })

  const visible = listings.filter(({ hidden }) => !hidden)
  const current = new Map(visible.map((listing) => [listing.package, listing]))
  await inBatches(visible, async (listing) => {
    try {
      const found = await readPackage(listing.package, get)
      if (!found) notes.set(listing.package, "npm doesn't have it any more")
      else current.set(listing.package, refresh(listing, found))
    } catch {
      notes.set(listing.package, "npm didn't answer")
    }
  })

  // When two want the same id, the one that was on npm first gets it.
  let added = proposed
    .sort(
      (a, b) =>
        a.created.localeCompare(b.created) ||
        a.listing.package.localeCompare(b.listing.package)
    )
    .map(({ listing }) => listing)
  // Leaving one out can leave another without the module it needs.
  for (;;) {
    const problems = conflictsIn(
      [...visible.map((old) => current.get(old.package)!), ...added],
      known
    )
    if (!problems.size) break
    let settled = false
    for (const old of visible) {
      const found = problems.get(old.package)
      if (!found || same(old, current.get(old.package)!)) continue
      current.set(old.package, old)
      notes.set(old.package, `Its new version doesn't fit: ${found.join(", ")}`)
      settled = true
    }
    // Listed packages settle first, because a new one may depend on them.
    if (settled) continue
    const left = added.filter((listing) => {
      const found = problems.get(listing.package)
      if (found) refused.set(listing.package, found)
      return !found
    })
    // Only a listed package is wrong, which the site's build reports.
    if (left.length === added.length) break
    added = left
  }
  return {
    added,
    changed: visible.flatMap((old) => {
      const next = current.get(old.package)!
      return same(old, next) ? [] : [next]
    }),
    refused,
    notes,
  }
}

/** Text in a code span, so a name can't mention anyone or add markup. */
const code = (text: string) => `\`${text.replace(/[`\r\n]/g, "")}\``

/** The pull request's description. */
export function describeDiscovery({
  added,
  changed,
  refused,
  notes,
}: Discovery) {
  const npm = (name: string) =>
    `[${code(name)}](https://www.npmjs.com/package/${name})`
  const section = (title: string, lines: string[]) =>
    lines.length ? [`## ${title}`, lines.join("\n")] : []
  return [
    "The weekly job found these on npm. It read what each package says about itself, and never ran its code.",
    ...section(
      "New",
      added.map(
        (listing) =>
          `- ${npm(listing.package)}, by ${code(listing.author)}, in ${code(listing.category)}: [code](${listing.source})`
      )
    ),
    ...section(
      "Changed",
      changed.map((listing) => `- ${npm(listing.package)}`)
    ),
    ...(added.length
      ? [
          "## Before you merge",
          [
            "- [ ] Each one does what it says, and isn't spam or harmful at a glance.",
            "- [ ] The author matches the account that has the code, and doesn't claim to be Def9.",
            "- [ ] The names, descriptions and categories are right. Edit the files here if not.",
          ].join("\n"),
          `To keep one out, set \`"hidden"\` in its file to \`"harmful"\`, \`"spam"\`, \`"impersonation"\` or \`"request"\`. If you delete the file, the job proposes it again.`,
        ]
      : []),
    ...section(
      "Left out",
      Array.from(
        refused,
        ([name, problems]) => `- ${npm(name)}: ${code(problems.join("; "))}`
      )
    ),
    ...section(
      "Worth a look",
      Array.from(notes, ([name, note]) => `- ${npm(name)}: ${code(note)}`)
    ),
  ].join("\n\n")
}

export const filesOf = ({ added, changed }: Discovery) =>
  [...added, ...changed].map((listing) => ({
    path: listingPath(listing.package),
    text: listingText(listing),
  }))
