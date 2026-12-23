import { defineService } from "@def9/core/server"
import type { z } from "zod"

import type { contract } from "../contract.ts"
import feedback from "../index.ts"
import { feedbackItemsModel } from "./models.ts"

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
      listFeedbacks({ pagination, search }: TopInput) {
        return feedbackItems.findMany({
          select: feedbackFields,
          ...(search && { search }),
          orderBy: [["votes", "desc"]],
          pagination,
        })
      },
      create(title: string) {
        return feedbackItems.create({ title, votes: 0 })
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
