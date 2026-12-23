import { defineModel } from "@def9/core/server"

import feedback from "../index.ts"

export const feedbackItemsModel = defineModel(feedback, {
  tenant: true,
  search: ["title"],
})
