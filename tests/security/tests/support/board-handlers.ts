import { defineHandlers, defineModel } from "@def9/core/server"

import { boards } from "./boards.ts"

const model = defineModel(boards, { tenant: true })

const handlers: ReturnType<typeof defineHandlers<typeof boards>> =
  defineHandlers(boards, { items: { model } })

export default handlers
