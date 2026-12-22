import { defineHandlers } from "@def9/core/server"

import bookmarks from "../index.ts"
import { bookmarksModel } from "./models.ts"
import { itemPolicy } from "./policies.ts"
import { bookmarksService } from "./services.ts"

export default defineHandlers(bookmarks, {
  items: { model: bookmarksModel, policy: itemPolicy },
  listAll: ({ input, use }) => use(bookmarksService).listAll(input),
})
