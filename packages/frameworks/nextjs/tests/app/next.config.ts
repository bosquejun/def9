import { join } from "node:path"

import { withDef9 } from "@def9/nextjs/config"

export default withDef9({
  cacheComponents: true,
  partialPrefetching: true,
  // The repository's folder, which has the packages this test links to.
  turbopack: { root: join(process.cwd(), "../../../../..") },
})
