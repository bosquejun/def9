import { mkdir, mkdtemp, realpath, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { pathToFileURL } from "node:url"

import admin from "@def9/admin"
import auth from "@def9/auth"
import {
  defineConfig,
  defineContract,
  defineModule,
  type AppConfig,
} from "@def9/core"

const manifest = JSON.stringify({
  type: "module",
  exports: { ".": "./index.js", "./contract": "./dist/contract.js" },
})
const contract = `import { defineContract } from "@def9/core"
export const contract = defineContract({ operations: {} })
`
const screens = (
  imports: string
) => `import { defineAdmin } from "@def9/admin-kit"
${imports}
export default defineAdmin(contract, { nav: [] })
`
const usesPeople = `import { contract as people } from "@acme/people/contract"
import { contract } from "../contract.js"
console.log(people)`

/** Browser files, as npm installs them. The tests never run them. */
const files = {
  "node_modules/@acme/people/package.json": manifest,
  "node_modules/@acme/people/dist/contract.js": contract,
  "node_modules/@acme/people/dist/admin/index.js": screens(
    `import { contract } from "../contract.js"`
  ),
  "node_modules/@acme/teams/package.json": manifest,
  "node_modules/@acme/teams/dist/contract.js": contract,
  "node_modules/@acme/teams/dist/admin/index.js": screens(usesPeople),
  "src/notes/contract.js": contract,
  "src/notes/admin/index.js": screens(usesPeople),
  // Not the core the admin uses, as when versions differ.
  "node_modules/@def9/core/package.json": manifest,
  "node_modules/@def9/core/index.js": `export const defineContract = () => "the app's other core"`,
  "package.json": "{}",
}

/**
 * An app with modules installed in node_modules, where the workspace's own
 * packages are only linked. The screens of `teams`, and those of the app's own
 * `notes`, use the contract of `people`. The caller removes `root`.
 */
export async function installedApp(): Promise<{
  root: string
  config: AppConfig
}> {
  const root = await realpath(await mkdtemp(join(tmpdir(), "def9 admin ")))
  for (const [path, text] of Object.entries(files)) {
    await mkdir(dirname(join(root, path)), { recursive: true })
    await writeFile(join(root, path), text)
  }
  const module = (id: string, folder: string) =>
    defineModule({
      id,
      contract: defineContract({ operations: {} }),
      admin: () =>
        import(pathToFileURL(join(root, folder, "admin/index.js")).href),
    })
  const config = defineConfig({
    modules: [
      module("people", "node_modules/@acme/people/dist"),
      module("teams", "node_modules/@acme/teams/dist"),
      module("notes", "src/notes"),
      auth(),
      admin(),
    ],
  })
  return { root, config }
}
