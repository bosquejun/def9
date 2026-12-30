import { defineHandlers } from "@def9/core/server"

import auth from "../index.ts"
import { userHandlers } from "./users/handlers.ts"
import { identityHandlers } from "./identities/handlers.ts"
import { passwordHandlers } from "./passwords/handlers.ts"
import { roleHandlers } from "./roles/handlers.ts"
import { sessionHandlers } from "./sessions/handlers.ts"
import { setupHandlers } from "./setup/handlers.ts"
import { apiKeyHandlers } from "./api-keys/handlers.ts"
import { tokenAccountHandlers } from "./token-accounts/handlers.ts"
import type { AuthHandlerGroup } from "./types.ts"

const handlers: AuthHandlerGroup = defineHandlers(auth, {
  ...setupHandlers,
  ...userHandlers,
  ...sessionHandlers,
  ...identityHandlers,
  ...tokenAccountHandlers,
  ...passwordHandlers,
  ...apiKeyHandlers,
  ...roleHandlers,
})

export default handlers
