import { defineService } from "def9/server"

import feedback from "../index.js"
import { items } from "./models.js"

export const itemsService = defineService(feedback, {
  setup: ({ model }) => {
    const feedbackItems = model(items)
    return {
      top(limit: number) {
        return feedbackItems.findMany({
          select: ["title"],
          orderBy: [
            ["votes", "desc"],
            [items.primaryKey.column, "asc"],
          ],
          limit,
        })
      },
    }
  },
})
