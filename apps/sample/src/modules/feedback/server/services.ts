import { defineService } from "def9/server"
import type { z } from "zod"

import type { contract } from "../contract.js"
import feedback from "../index.js"
import { items } from "./models.js"

type TopInput = z.output<typeof contract.operations.listTopFeedbacks.input>

const feedbackFields = [
  "id",
  "title",
  "votes",
  "createdAt",
  "updatedAt",
] as const

export const itemsService = defineService(feedback, {
  setup: ({ model }) => {
    const feedbackItems = model(items)
    return {
      top({ pagination }: TopInput) {
        return feedbackItems.findMany({
          select: feedbackFields,
          orderBy: [["votes", "desc"]],
          pagination,
        })
      },
      get(id: string) {
        return feedbackItems.findById(id, { select: feedbackFields })
      },
    }
  },
})
