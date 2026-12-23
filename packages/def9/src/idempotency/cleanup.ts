import type { DatabaseConnection } from "../app/providers.ts"
import type { Module } from "../contract/module.ts"
import { defineJob } from "../jobs/definition.ts"
import type { RegisteredJob } from "../jobs/queue.ts"
import { hasIdempotentOperations } from "./rules.ts"
import { createKeyStore } from "./store.ts"

/** Deletes the answers whose time is over, every hour, in each database that keeps some. */
export function cleanupJobs(
  modules: readonly Module[],
  getDatabase: (module: Module) => DatabaseConnection | undefined
): RegisteredJob[] {
  const owners = modules.filter(hasIdempotentOperations)
  if (!owners.length) return []
  return [
    {
      name: "idempotency:cleanup",
      definition: defineJob(owners[0], {
        schedule: "23 * * * *",
        run: async () => {},
      }),
      async run(_input, { signal }) {
        for (const database of new Set(owners.map(getDatabase))) {
          if (database) await createKeyStore(database).removeExpired(signal)
        }
      },
    },
  ]
}
