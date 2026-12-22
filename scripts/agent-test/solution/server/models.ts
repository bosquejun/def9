import { defineModel } from "@def9/core/server"

import bookmarks from "../index.ts"

export const bookmarksModel = defineModel(bookmarks, {
  unique: [["ownerId", "url"]],
})
