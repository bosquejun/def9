import { defineModel, defineService } from "@def9/core/server"

import changelog from "../index.ts"

const entriesModel = defineModel(changelog)

/** Marks the code that answers, so a test can edit it. */
const version = "one"
let reads = 0

export const entriesService = defineService(changelog, {
  setup: ({ model }) => {
    const entries = model(entriesModel)
    return {
      list: () =>
        entries.findMany({
          select: ["id", "title", "createdAt", "updatedAt"],
          orderBy: [["createdAt", "asc"]],
        }),
      add: (title: string) => entries.create({ title }),
      now: () => ({ now: `${version} ${new Date().toISOString()}` }),
      count: () => ({ reads: ++reads }),
    }
  },
})
