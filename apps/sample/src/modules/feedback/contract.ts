import { defineContract, defineEntity, error, query } from "def9"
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
  errors: {
    FEEDBACK_NOT_FOUND: error({
      kind: "not_found",
      message: "Feedback was not found.",
    }),
  },
  operations: {
    listTopFeedbacks: query({
      path: "/",
      auth: "public",
      label: "List Top Feedback",
      description: "List feedback with the most votes.",
      paginate: true,
    }),
    getFeedback: query({
      path: "/{id}",
      auth: "public",
      label: "Get Feedback",
      input: z.object({ id: z.string().min(1) }),
      errors: ["FEEDBACK_NOT_FOUND"],
    }),
  },
})
