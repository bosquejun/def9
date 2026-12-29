import { defineModel, defineService } from "@def9/core/server"

import releases from "../index.ts"

const releasesModel = defineModel(releases)

export const releasesService = defineService(releases, {
  setup: ({ model }) => {
    const table = model(releasesModel)
    return {
      list: () =>
        table.findMany({
          select: ["id", "title", "notes", "createdAt", "updatedAt"],
          orderBy: [["createdAt", "desc"]],
        }),
      publish: (release: { title: string; notes: string }) =>
        table.create(release),
    }
  },
})
