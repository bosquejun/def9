import { defineHandlers } from "def9/server"

import feedback from "../index.js"
import { itemsService } from "./services.js"

export default defineHandlers(feedback, {
  listTopFeedbacks: ({ input, use }) => use(itemsService).listFeedbacks(input),
  getFeedback: ({ input, use }) => use(itemsService).get(input.id),
})
