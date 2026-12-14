import { defineService } from "def9/server"
import type { z } from "zod"

import type { contract } from "../contract.js"
import feedback from "../index.js"
import { feedbackItemsModel } from "./models.js"

type TopInput = z.output<typeof contract.operations.listTopFeedbacks.input>

const feedbackFields = [
  "id",
  "title",
  "votes",
  "createdAt",
  "updatedAt",
] as const

export const itemsService = defineService(feedback, {
  setup: ({ appError, model }) => {
    const feedbackItems = model(feedbackItemsModel)
    return {
      listFeedbacks({ pagination }: TopInput) {
        return feedbackItems.findMany({
          select: feedbackFields,
          orderBy: [["votes", "desc"]],
          pagination,
        })
      },
      async get(id: string) {
        const key = feedbackItemsModel.schema.shape.id.safeParse(id)
        if (key.success) {
          const item = await feedbackItems.findById(key.data, {
            select: feedbackFields,
          })
          if (item) return item
        }
        throw appError("FEEDBACK_NOT_FOUND", `No feedback with ID ${id}`)
      },
    }
  },
})
