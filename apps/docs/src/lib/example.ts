import { readFile } from "node:fs/promises"
import { join } from "node:path"

import { listOperations } from "@def9/core/adapters"
import { createRouteTable } from "@def9/http/routes"

import { waitlist } from "../examples/waitlist.ts"

/** Reads an example's source, so the page shows the file that gets compiled. */
export async function readExample(name: string) {
  const file = join(process.cwd(), "src/examples", `${name}.ts`)
  return (await readFile(file, "utf8")).trim()
}

const id = "waitlist"

/** The endpoints Def9 derives from the example contract. */
export function exampleEndpoints() {
  const listing = listOperations(id, waitlist)
  return Array.from(
    createRouteTable(listing).byOperation,
    ([name, { method, pathname }]) => {
      const auth = listing.operationDefinition(name)?.auth
      const permission =
        typeof auth === "object" ? `${id}:${auth.name}` : undefined
      return { name, method, pathname, permission }
    }
  )
}
