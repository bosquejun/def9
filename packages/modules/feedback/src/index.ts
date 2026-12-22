import { defineModule } from "@def9/core"

import { contract } from "./contract.ts"

const feedback = defineModule({
  id: "feedback",
  contract,
  migrations: () => import("./server/migrations.ts"),
  server: () => import("./server/handlers.ts"),
  admin: () => import("./admin/index.ts"),
})

export default feedback
