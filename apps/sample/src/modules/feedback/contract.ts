import { defineContract, defineEntity, query } from "def9"
import { z } from "zod"

export const FeedbackItem = defineEntity({
  schema: {
    title: z.string(),
    votes: z.number().int(),
  },
  idPrefix: "fbi",
})

export const contract = defineContract({
  entity: FeedbackItem,
  operations: {
    listTopFeedbacks: query({
      path: "/",
      auth: "public",
      label: "List Top Feedback",
      description: "List feedback with the most votes.",
      paginate: true,
      output: FeedbackItem.array(),
    }),
    getFeedback: query({
      path: "/{id}",
      auth: "public",
      label: "Get Feedback",
      input: FeedbackItem.pick({ id: true }),
      output: FeedbackItem.nullable(),
    }),
  },
})
