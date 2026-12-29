import { defineHandlers } from "@def9/core/server"

import releases from "../index.ts"
import { releasesService } from "./services.ts"

const handlers: ReturnType<typeof defineHandlers<typeof releases>> =
  defineHandlers(releases, {
    listReleases: ({ use }) => use(releasesService).list(),
    publishRelease: ({ input, use }) => use(releasesService).publish(input),
  })

export default handlers
