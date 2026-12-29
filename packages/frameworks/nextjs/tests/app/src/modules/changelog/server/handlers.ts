import { defineHandlers } from "@def9/core/server"

import changelog from "../index.ts"
import { entriesService } from "./services.ts"

const handlers: ReturnType<typeof defineHandlers<typeof changelog>> =
  defineHandlers(changelog, {
    listEntries: ({ use }) => use(entriesService).list(),
    readClock: ({ use }) => use(entriesService).now(),
    countReads: ({ use }) => use(entriesService).count(),
    addEntry: ({ input, use }) => use(entriesService).add(input.title),
  })

export default handlers
