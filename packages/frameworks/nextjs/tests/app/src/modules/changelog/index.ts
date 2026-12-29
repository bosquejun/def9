import { defineModule } from "@def9/core"

import { contract } from "./contract.ts"

const changelog = defineModule({
  id: "changelog",
  contract,
  migrations: () => import("./server/migrations.ts"),
  server: () => import("./server/handlers.ts"),
  admin: () => import("./admin/index.tsx"),
})

export default changelog
