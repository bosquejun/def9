import { defineModule } from "@def9/core"

import { contract } from "./contract.ts"

const bookmarks = defineModule({
  id: "bookmarks",
  contract,
  migrations: () => import("./server/migrations.ts"),
  server: () => import("./server/handlers.ts"),
})
export default bookmarks
