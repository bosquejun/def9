import {
  defineContract,
  defineEntity,
  error,
  mutation,
  query,
  searchInput,
} from "@def9/core"
import { z } from "zod"

export const FeedbackItem = defineEntity({
  schema: {
    title: z.string(),
    votes: z.number().int(),
  },
  idPrefix: "fbi",
})

export const contract = defineContract({
  // Each organization has its own feedback.
  tenant: "required",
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
      label: "List Top Feedback",
      description: "List feedback with the most votes.",
      paginate: true,
      input: z.object({ search: searchInput }),
    }),
    getFeedback: query({
      path: "/{id}",
      label: "Get Feedback",
      description: "One piece of feedback, by ID.",
      input: z.object({ id: z.string().min(1) }),
      errors: ["FEEDBACK_NOT_FOUND"],
    }),
    createFeedback: mutation({
      path: "/",
      label: "Create Feedback",
      description: "Add feedback as the signed-in user.",
      rateLimit: { max: 10, window: "1m" },
      input: z.object({
        title: z
          .string()
          .trim()
          .min(1, "Enter a title")
          .max(200, "Use at most 200 characters"),
      }),
      output: FeedbackItem,
    }),
  },
})
