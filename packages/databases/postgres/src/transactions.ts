import { setTimeout as delay } from "node:timers/promises"

import type { ModelReadOptions } from "@def9/core/adapters"
import { sql, type Kysely, type Transaction } from "kysely"

import { isConflict, isLockTimeout, refusedWrite } from "./errors.ts"
import { findRows, type NullableColumns } from "./reads.ts"
import {
  execute,
  rowOperations,
  transactionRows,
  type RowOperations,
} from "./rows.ts"
import { createTurns } from "./turns.ts"

/** Tries beside other transactions, before the app's others wait for this one. */
const sharedTries = 2
const allTries = 8
/** How long a try that runs alone waits for a lock, which only another program can hold. */
const aloneLockTimeoutMs = 5_000

/** A transaction that has to start again because of another one. */
class LostTransaction extends Error {}

/** Every read and write of an app, as if its transactions ran one at a time. */
export function isolatedRows<Database>(
  db: Kysely<Database>,
  nullable: NullableColumns,
  maxConnections: number
) {
  // Leaves a connection for reads, so waiting transactions never hold them up.
  const takeTurn = createTurns(Math.max(1, maxConnections - 1))

  /**
   * Runs the callback in a transaction, and again while Postgres refuses it
   * because of another one. The last tries run alone, so that a busy app
   * can't keep refusing the same transaction.
   */
  async function run<Result>(
    callback: (transaction: Transaction<Database>) => Promise<Result>
  ) {
    for (let tries = 1; ; tries++) {
      const alone = tries > sharedTries
      try {
        return await takeTurn(alone, () =>
          db
            .transaction()
            .setIsolationLevel("serializable")
            .execute(async (transaction) => {
              if (alone)
                await sql`set local lock_timeout = ${sql.lit(aloneLockTimeoutMs)}`.execute(
                  transaction
                )
              return callback(transaction)
            })
        )
      } catch (error) {
        const lost = error instanceof LostTransaction
        const cause = lost ? error.cause : error
        if (!lost && !isConflict(cause)) throw cause
        if (tries === allTries || (alone && isLockTimeout(cause))) throw cause
        await delay(Math.random() * 5 * tries)
      }
    }
  }

  return {
    // A single read sees one moment of the database without a transaction.
    ...rowOperations(
      (table: string, options: ModelReadOptions) =>
        findRows(db, table, options, nullable),
      async (write) => {
        try {
          return await run((transaction) => execute(transaction, write))
        } catch (error) {
          throw await refusedWrite(db, write.table, error)
        }
      }
    ),
    /** The callback may run more than once, and only its last run is stored. */
    transaction: (callback: (rows: RowOperations) => Promise<void>) =>
      run(async (transaction) => {
        const { rows, lost } = transactionRows(transaction, nullable)
        try {
          await callback(rows)
        } catch (error) {
          if (!lost()) throw error
        }
        if (lost()) throw new LostTransaction(undefined, { cause: lost() })
      }),
  }
}
