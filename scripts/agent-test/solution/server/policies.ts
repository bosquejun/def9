import { defineResourcePolicy } from "@def9/core/server"

import bookmarks from "../index.ts"

export const itemPolicy = defineResourcePolicy(bookmarks, "items", {
  scope: ({ authUser }) => ({ ownerId: authUser.id }),
})
