import { join } from "node:path"
import { buildRegistry } from "../../../packages/registry/build.ts"
import metadata from "../package.json" with { type: "json" }

await buildRegistry(
  metadata.version,
  join(import.meta.dirname, "../dist/registry")
)

// Distribute the same page implementation that the admin kit uses.
const { readFile, writeFile } = await import("node:fs/promises")
const page = await readFile(
  join(
    import.meta.dirname,
    "../../../packages/admin-kit/src/resource-page.tsx"
  ),
  "utf8"
)
const template = page
  .replace('"@def9/client/query"', '"@def9/admin-kit/resources"')
  .replace(
    'import { GrantsContext, useModule, useTenant } from "./context.ts"',
    'import { GrantsContext } from "@def9/admin-kit/host"\nimport { useModule, useTenant } from "@def9/admin-kit"'
  )
  .replace(
    /from "\.\/(page|navigation|confirm-dialog)\.tsx"/g,
    'from "@def9/admin-kit"'
  )
  .replace(
    /from "\.\/(resource-form|resource-fields|resource|define-admin)\.tsx?"/g,
    'from "@def9/admin-kit/resources"'
  )
if (template.includes('from "./'))
  throw new Error("Unmapped admin kit import in the editable page template.")
await writeFile(
  join(import.meta.dirname, "../dist/registry/screen.txt"),
  template
)
