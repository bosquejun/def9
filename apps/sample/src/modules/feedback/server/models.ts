import { defineModel } from "def9/server"

import { Item } from "../contract.js"
import feedback from "../index.js"

export const items = defineModel(feedback, { schema: Item, idPrefix: "fbi" })
