import { AsyncLocalStorage } from "node:async_hooks"

import type { DatabaseConnection, RowOperations } from "../app/providers.ts"
import { idempotencyTable } from "./migrations.ts"

/** A request with a key while its handler runs. */
export type RunningRequest = {
  connection: DatabaseConnection
  id: string
  run: string
}

// A transaction can start in a service that outlives the request, or in another
// module, so the request travels with the calls instead of with the services.
const running = new AsyncLocalStorage<RunningRequest>()

export function whileRunning<Result>(
  request: RunningRequest,
  task: () => Promise<Result>
) {
  return running.run(request, task)
}

/**
 * Records in a transaction that the running request saved something. Both are
 * stored together, so it holds even if the app stops right after the commit.
 */
export async function markSaved(
  connection: DatabaseConnection,
  database: RowOperations
) {
  const request = running.getStore()
  if (request?.connection !== connection) return
  await database.update?.(
    idempotencyTable,
    [
      ["id", request.id],
      ["run", request.run],
    ],
    { saved: 1 }
  )
}
