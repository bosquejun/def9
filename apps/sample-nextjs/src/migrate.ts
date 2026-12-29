import { applyPendingMigrations } from "@def9/core/server"

import config from "./def9.config.ts"

await applyPendingMigrations(config)
