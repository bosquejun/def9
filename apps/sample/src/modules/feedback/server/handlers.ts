import { defineHandlers } from "def9/server"

import feedback from "../index.ts"
import { itemsService } from "./services.ts"

export default defineHandlers(feedback, {
  listTopFeedbacks: ({ input, use }) => use(itemsService).listFeedbacks(input),
  getFeedback: ({ input, use }) => use(itemsService).get(input.id),
  createFeedback: ({ input, use }) => use(itemsService).create(input.title),
})
