import { defineModule } from "def9"

import { contract } from "./contract.ts"

const feedback = defineModule({
  id: "feedback",
  contract,
  server: () => import("./server/handlers.ts"),
})

export default feedback
