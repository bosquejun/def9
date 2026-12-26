// Turns a package on npm into a file for the directory, or says why it can't
// be one yet. It only reads what npm says, and never installs or runs a package.
import { z } from "zod"

import type { NpmPackage } from "./npm.ts"
import {
  address,
  blockSchema,
  categorySchema,
  connectionSchema,
  keyword,
  listingSchema,
  typeKeywords,
  type Category,
  type Listing,
} from "./schemas.ts"

const person = z.union([
  z.string().transform((text) => text.replace(/\s*[<(].*$/, "")),
  z.object({ name: z.string() }).transform(({ name }) => name),
])

const repositorySchema = z.union([
  z.string().transform((url) => ({ url, directory: undefined })),
  z.object({ url: z.string(), directory: z.string().optional() }),
])

/** Where people can read the code, from any way npm lets authors write it. */
function sourceOf(repository: unknown) {
  const { data } = repositorySchema.safeParse(repository)
  if (!data) return undefined
  const url = data.url
    .replace(/^(?:github:)?([\w.-]+\/[\w.-]+)$/, "https://github.com/$1")
    .replace(/^git\+/, "")
    .replace(/^(?:ssh:\/\/)?git@([\w.-]+)[:/]/, "https://$1/")
    .replace(/^git:/, "https:")
    .replace(/(?:\.git)?(?:#.*)?$/, "")
  const folder = data.directory?.replace(/^\.?\/+|\/+$/g, "")
  const source =
    folder && url.startsWith("https://github.com/")
      ? `${url}/tree/HEAD/${folder}`
      : url
  return address.safeParse(source).data
}

/** The author's own docs, unless it's npm's default, the README on GitHub. */
function docsOf(homepage: unknown, source: string) {
  const { data } = address.safeParse(homepage)
  const repository = source.replace(/\/tree\/HEAD\/.*$/, "")
  return data?.startsWith(repository) ? undefined : data
}

/** A name for people, from `@acme/def9-audit-log` to "Audit log". */
function nameOf(npmName: string) {
  const words = npmName
    .replace(/^@[^/]+\//, "")
    .replace(/^def9[-_.]/, "")
    .replace(/[-_.]+/g, " ")
  return words.charAt(0).toUpperCase() + words.slice(1)
}

/** npm shows a description without a period, and often without a capital. */
function sentenceOf(description: unknown) {
  if (typeof description !== "string") return undefined
  const text = description.trim()
  if (!text) return undefined
  const ended = /[.!?]$/.test(text) ? text : `${text}.`
  return ended.charAt(0).toUpperCase() + ended.slice(1)
}

const hints: [Category, RegExp][] = [
  ["payments", /^(billing|payments?|subscriptions?|invoices?|stripe)$/],
  ["identity", /^(auth|authentication|identity|sso|oauth|users?|teams?)$/],
  ["administration", /^(admin|administration|audit|audit-log)$/],
]

/** The category an author gave, or a guess for a person to correct. */
function categoryOf(
  { type, category }: z.infer<typeof blockSchema>,
  keywords: readonly string[]
) {
  if (type === "adapter") return connectionSchema.safeParse(category).data
  return (
    categorySchema.safeParse(category).data ??
    hints.find(([, words]) => keywords.some((word) => words.test(word)))?.[0] ??
    "other"
  )
}

/** Def9's own messages, without anything the package's author wrote. */
const messagesOf = (error: z.ZodError, path: string) =>
  error.issues.map(
    (issue) =>
      `${[path, ...issue.path].filter(Boolean).join(".")}: ${issue.message}`
  )

export type Proposal =
  | { listing: Listing; problems?: never }
  | { listing?: never; problems: string[] }

/** The file a package would get, or what its author has to change first. */
export function propose(name: string, found: NpmPackage): Proposal {
  const { manifest, readme, publisher } = found
  const problems: string[] = []
  const keywords = z.array(z.string()).safeParse(manifest.keywords).data ?? []
  const block = blockSchema.safeParse(manifest.def9 ?? {})
  if (!manifest.def9) problems.push("package.json has no def9 field")
  else if (block.error) problems.push(...messagesOf(block.error, "def9"))

  const wanted = [
    keyword,
    ...(block.data ? [typeKeywords[block.data.type]] : []),
  ]
  for (const word of wanted)
    if (!keywords.includes(word)) problems.push(`It needs the keyword ${word}`)
  if (!manifest.peerDependencies?.["@def9/core"])
    problems.push("@def9/core isn't in peerDependencies")
  if (typeof manifest.license !== "string" || !manifest.license)
    problems.push("It has no license")
  if (!readme.trim()) problems.push("It has no README")
  if (manifest.deprecated) problems.push("It's deprecated on npm")
  const source = sourceOf(manifest.repository)
  if (!source) problems.push("repository isn't a public https address")
  if (!block.data || !source) return { problems }

  const { type, id, extends: targets, needs, icon } = block.data
  const listing = listingSchema.safeParse({
    type,
    id,
    name: nameOf(name),
    author: person.safeParse(manifest.author).data?.trim() || publisher,
    description: sentenceOf(manifest.description),
    category: categoryOf(block.data, keywords),
    icon,
    source,
    docs: docsOf(manifest.homepage, source),
    extends: targets,
    needs,
  })
  if (listing.error) problems.push(...messagesOf(listing.error, ""))
  if (problems.length || !listing.data) return { problems }
  return { listing: { ...listing.data, package: name } }
}

/**
 * A listed package with what its code decides taken from npm again. The words,
 * the category and the icon stay as a person last approved them.
 */
export function refresh(listing: Listing, found: NpmPackage): Listing {
  const { data } = blockSchema.safeParse(found.manifest.def9)
  if (!data || data.type !== listing.type) return listing
  return {
    ...listing,
    id: data.id,
    extends: data.extends,
    needs: data.needs,
    source: sourceOf(found.manifest.repository) ?? listing.source,
  }
}

/** A file's text, without the fields that say nothing. */
export function listingText(listing: Listing) {
  const entries = Object.entries(listing).filter(
    ([field, value]) =>
      // The file's path has the package's name.
      field !== "package" &&
      value !== undefined &&
      !(Array.isArray(value) && !value.length)
  )
  return JSON.stringify(Object.fromEntries(entries), null, 2) + "\n"
}
