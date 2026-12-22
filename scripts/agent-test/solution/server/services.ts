import { defineService } from "@def9/core/server"
import type { z } from "zod"

import type { contract } from "../contract.ts"
import bookmarks from "../index.ts"
import { bookmarksModel } from "./models.ts"

type ListInput = z.output<typeof contract.operations.listAll.input>

export const bookmarksService = defineService(bookmarks, {
  setup: ({ model }) => {
    const rows = model(bookmarksModel)
    return {
      listAll({ pagination }: ListInput) {
        return rows.findMany({
          select: ["id", "url", "title", "ownerId", "createdAt", "updatedAt"],
          orderBy: [["createdAt", "desc"]],
          pagination,
        })
      },
    }
  },
})
