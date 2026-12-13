import { defineHandlers } from "def9/server"

import feedback from "../index.js"
import { itemsService } from "./services.js"

export default defineHandlers(feedback, {
  getTop: ({ input, use }) => use(itemsService).top(input.limit),
})
