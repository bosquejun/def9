import { readFileSync } from "node:fs"
import { join } from "node:path"

import type { IconData } from "@def9/ui/components/icon"
import { cache } from "react"

/** A package in the directory, as its own page shows it. */
export type DirectoryPackage = {
  id: string
  name: string
  /** Who makes it. */
  author: string
  description: string
  type: "Module" | "Extension" | "Adapter"
  category: string
  /** Its name on npm. */
  package: string
  command: string
  /** Whether Def9 makes it, under @def9 on npm. */
  official: boolean
  /** The drawing on its piece. */
  icon?: IconData | undefined
  source: string
  docs?: string | undefined
  /** The operations it adds to, by module. */
  adds: { id: string; name: string; operations: string[] }[]
  /** The modules an app needs before this one. */
  first: { id: string; name: string }[]
}

/** A package's newest release on npm. */
export type Release = {
  version: string
  /** When it was released, as an ISO date. */
  released?: string | undefined
  /** The Def9 versions it works with, such as ^0.2.0. */
  def9?: string | undefined
  deprecated: boolean
}

/** A file that scripts/generate.ts writes. */
const generated = (name: string): unknown =>
  JSON.parse(
    readFileSync(
      join(process.cwd(), "content/generated/directory", name),
      "utf8"
    )
  )

/** Every package in the directory. */
export const directoryPackages = cache(
  () => generated("packages.json") as DirectoryPackage[]
)

const downloads = cache(
  () => generated("downloads.json") as Record<string, number>
)

/** A package's downloads in the month before the site was built, if any. */
export const downloadsOf = (name = "") => downloads()[name]

const releases = cache(
  () => generated("releases.json") as Record<string, Release>
)

/** A package's newest release when the site was built, if npm answered. */
export const releaseOf = (name = ""): Release | undefined => releases()[name]

const warnings = cache(
  () => generated("warnings.json") as Record<string, string>
)

/** What to warn people about before they install a package, if anything. */
export const warningOf = (name = ""): string | undefined => warnings()[name]

/** One of them, by its ID. */
export const directoryPackage = (id: string) =>
  directoryPackages().find((entry) => entry.id === id)
