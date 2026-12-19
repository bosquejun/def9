import { defineModel } from "def9/server"

import feedback from "../index.ts"

export const feedbackItemsModel = defineModel(feedback, { tenant: true })
