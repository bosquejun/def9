import { defineModule } from "@def9/core"

import { contract } from "./contract.ts"

const releases = defineModule({
  id: "releases",
  contract,
  migrations: () => import("./server/migrations.ts"),
  server: () => import("./server/handlers.ts"),
})

export default releases
