import { defineContract, query } from "def9"
import { z } from "zod"

export const Item = z.object({
  title: z.string(),
  votes: z.number().int(),
})

export const contract = defineContract({
  operations: {
    getTop: query({
      auth: "public",
      collection: true,
      label: "List Top Feedback",
      description: "List feedback titles with the most votes.",
      input: z.object({
        limit: z.coerce.number().int().min(1).max(10).default(2),
      }),
      output: Item.pick({ title: true }).array(),
    }),
  },
})
