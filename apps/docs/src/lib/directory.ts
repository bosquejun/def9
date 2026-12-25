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

/** Every package in the directory. scripts/directory.ts writes the file. */
export const directoryPackages = cache(() => {
  const file = join(process.cwd(), "content/generated/directory/packages.json")
  return JSON.parse(readFileSync(file, "utf8")) as DirectoryPackage[]
})

/** One of them, by its ID. */
export const directoryPackage = (id: string) =>
  directoryPackages().find((entry) => entry.id === id)
