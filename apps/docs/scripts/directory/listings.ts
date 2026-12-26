// Reads the directory/ folder, and checks each package against the others.
import { readdir, readFile } from "node:fs/promises"
import { join } from "node:path"

import type { Module } from "@def9/core"
import { listOperations } from "@def9/core/adapters"
import { z } from "zod"

import { listingSchema, packageName, type Listing } from "./schemas.ts"

/** The folder with one file for each package by another author. */
export const listingsFolder = join(import.meta.dirname, "../../../../directory")

/** Where a package's file is, in the repository. */
export const listingPath = (name: string) => `directory/${name}.json`

/** What's taken and what can be extended, before anyone else's packages. */
export type Known = {
  /** The operations of each of Def9's modules, by its ID. */
  operations: ReadonlyMap<string, readonly string[]>
  adapters: ReadonlySet<string>
  names: ReadonlySet<string>
}

export const operationsOf = ({ id, contract }: Module) =>
  listOperations(id, contract).operationNames

/** The module and the operation in a name such as `organizations.createInvite`. */
export function place(target: string) {
  const dot = target.indexOf(".")
  return { module: target.slice(0, dot), operation: target.slice(dot + 1) }
}

/** Reads one file, or says what's wrong with it. */
export function parseListing(name: string, input: unknown): Listing {
  const parsed = z
    .object({ package: packageName, listing: listingSchema })
    .safeParse({ package: name, listing: input })
  if (parsed.error)
    throw new Error(
      `Fix ${listingPath(name)}:\n${z.prettifyError(parsed.error)}`
    )
  return { ...parsed.data.listing, package: parsed.data.package }
}

/** Every file in the folder, hidden packages included, by the package's name. */
export async function readListings(folder = listingsFolder) {
  const files = await readdir(folder, { recursive: true })
  const names = files
    .filter((file) => file.endsWith(".json"))
    .map((file) => file.replaceAll("\\", "/").replace(/\.json$/, ""))
    .sort()
  return Promise.all(
    names.map(async (name) => {
      const text = await readFile(join(folder, `${name}.json`), "utf8")
      return parseListing(name, JSON.parse(text))
    })
  )
}

/** What's wrong with each package next to the others, by its name on npm. */
export function conflictsIn(listings: readonly Listing[], known: Known) {
  const problems = new Map<string, string[]>()
  // An app can't have two modules with one id, so neither can the directory.
  // Every page has its package's id in the address too.
  const ids = new Set([...known.operations.keys(), ...known.adapters])
  const names = new Set(known.names)
  const adapters = new Set(known.adapters)
  for (const listing of listings) {
    const own: string[] = []
    if (ids.has(listing.id)) own.push(`The id ${listing.id} is taken`)
    if (names.has(listing.name)) own.push(`The name ${listing.name} is taken`)
    ids.add(listing.id)
    names.add(listing.name)
    if (listing.type === "adapter") adapters.add(listing.id)
    problems.set(listing.package, own)
  }
  for (const listing of listings) {
    const own = problems.get(listing.package)!
    const targets = listing.extends.map(place)
    const modules = [...targets.map(({ module }) => module), ...listing.needs]
    for (const id of new Set(modules)) {
      if (adapters.has(id)) own.push(`${id} is an adapter, not a module`)
      else if (id === listing.id) own.push(`${id} can't build on itself`)
      else if (!ids.has(id)) own.push(`${id} isn't in the directory`)
    }
    // Only the operations of Def9's own modules are known here.
    for (const { module, operation } of targets)
      if (known.operations.get(module)?.includes(operation) === false)
        own.push(`${module} has no operation ${operation}`)
  }
  return new Map([...problems].filter(([, own]) => own.length))
}

/**
 * The packages that have a card. One that builds on a hidden package goes
 * with it, so hiding a harmful one never waits for the others.
 */
export function visibleListings(listings: readonly Listing[], known: Known) {
  let visible = listings.filter(({ hidden }) => !hidden)
  const ids = new Set(visible.map(({ id }) => id))
  const gone = new Set(
    listings.flatMap(({ hidden, id }) =>
      hidden && !ids.has(id) && !known.operations.has(id) ? [id] : []
    )
  )
  for (let before = -1; before !== gone.size;) {
    before = gone.size
    visible = visible.filter(({ id, needs, extends: targets }) => {
      const stays = ![
        ...needs,
        ...targets.map((name) => place(name).module),
      ].some((module) => gone.has(module))
      if (!stays) gone.add(id)
      return stays
    })
  }
  const conflicts = conflictsIn(visible, known)
  if (conflicts.size)
    throw new Error(
      Array.from(
        conflicts,
        ([name, problems]) =>
          `Fix ${listingPath(name)}:\n${problems.join("\n")}`
      ).join("\n")
    )
  return visible
}
