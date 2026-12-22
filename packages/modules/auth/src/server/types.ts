import type { defineHandlers } from "@def9/core/server"

import type auth from "../index.ts"

export type AuthHandlerGroup = ReturnType<typeof defineHandlers<typeof auth>>
/** Some of the module's handlers. `handlers.ts` combines the groups. */
export type AuthHandlers = AuthHandlerGroup["handlers"]
