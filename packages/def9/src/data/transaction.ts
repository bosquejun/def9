import { AsyncLocalStorage } from "node:async_hooks"

import { z } from "zod"

import type { DatabaseConnection, RowOperations } from "../app/providers.ts"
import type { Module } from "../contract/module.ts"
import { markSaved } from "../idempotency/marker.ts"

const rowOperations = ["findMany", "insert", "update", "delete"] as const

type Transaction = {
  connection: DatabaseConnection
  module: Module
  database: RowOperations
  ended: boolean
  /** The first failure inside, after which nothing may be committed. */
  failure?: { cause: unknown }
  /** A transaction on another connection that this one started in. */
  parent?: Transaction
  /** Work to do once the outermost transaction commits, dropped if it rolls back. */
  afterCommit: (() => Promise<void>)[]
}

// Services keep their models for longer than one request, so the transaction
// travels with the calls made inside it rather than with the models.
const current = new AsyncLocalStorage<Transaction>()

function activeOn(connection: DatabaseConnection) {
  let transaction = current.getStore()
  while (transaction && transaction.connection !== connection) {
    transaction = transaction.parent
  }
  return transaction
}

/** Finds the transaction a module's call belongs to, if it runs inside one. */
function joinable(module: Module, connection: DatabaseConnection) {
  const transaction = activeOn(connection)
  if (!transaction) return undefined
  if (transaction.ended) {
    throw new Error(
      `Module ${module.id} used the database after its transaction ended. Await every call inside transaction().`
    )
  }
  if (transaction.module !== module) {
    // Waiting for the transaction to end would never finish from inside it.
    throw new Error(
      `Module ${module.id} can't use the database inside a transaction of module ${transaction.module.id}. Call it before or after the transaction.`
    )
  }
  return transaction
}

/** Whether the caller runs inside a transaction, of any module. */
export function inTransaction() {
  return current.getStore() !== undefined
}

/**
 * Runs the task now, or, inside a transaction, once it commits. A rollback
 * drops it. Use it for side effects that must not happen for a change that
 * was never stored, such as queuing a job.
 */
export async function afterCommit(task: () => Promise<void>) {
  const transaction = current.getStore()
  if (!transaction) return task()
  if (transaction.ended) {
    throw new Error(
      "Work was queued after its transaction ended. Await every call inside transaction()."
    )
  }
  transaction.afterCommit.push(task)
}

/** Hands committed work to the enclosing transaction, or runs it. */
async function runAfterCommit(module: Module, transaction: Transaction) {
  if (transaction.parent) {
    transaction.parent.afterCommit.push(...transaction.afterCommit)
    return
  }
  for (const task of transaction.afterCommit) {
    try {
      await task()
    } catch (cause) {
      throw new Error(
        `A transaction of module ${module.id} committed, but work queued to follow it failed`,
        { cause }
      )
    }
  }
}

/** The row operations a module's model call runs on. */
export function rowOperationsFor(
  module: Module,
  connection: DatabaseConnection | undefined
): RowOperations | undefined {
  return connection && (joinable(module, connection)?.database ?? connection)
}

/** Keeps count of the calls under way, so none can run after the commit. */
function trackCalls(database: RowOperations) {
  const pending = new Set<Promise<unknown>>()
  let wrote = false
  const tracked = Object.fromEntries(
    rowOperations.flatMap((name) => {
      const operation = database[name] as
        ((...args: unknown[]) => unknown) | undefined
      if (!operation) return []
      const call = (...args: unknown[]) => {
        if (name !== "findMany") wrote = true
        const result = Promise.resolve(operation(...args))
        pending.add(result)
        const done = () => pending.delete(result)
        result.then(done, done)
        return result
      }
      return [[name, call]]
    })
  ) as RowOperations
  return {
    tracked,
    settle: () => Promise.allSettled(pending),
    wrote: () => wrote,
  }
}

const callbackSchema = z.custom<() => Promise<unknown>>(
  (value) => typeof value === "function",
  "Expected a function to run in the transaction"
)

const optionsSchema = z
  .strictObject({
    timeoutMs: z
      .int()
      .min(1)
      .max(60_000)
      .default(5_000)
      .describe(
        "How long the callback may take before the transaction is rolled back. One inside another shares the outer one's time."
      ),
  })
  .describe("Limits for one transaction.")

export type RunTransaction = <Result>(
  run: () => Promise<Result>,
  options?: z.input<typeof optionsSchema>
) => Promise<Result>

/** Rejects once the time is up, so nothing can hold the database forever. */
async function withTimeLimit<Result>(
  module: Module,
  timeoutMs: number,
  run: () => Promise<Result>
) {
  let timer: ReturnType<typeof setTimeout> | undefined
  const expired = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () =>
        reject(
          new Error(
            `A transaction of module ${module.id} was rolled back after ${timeoutMs} ms. Keep slow work outside, and make every database call through model().`
          )
        ),
      timeoutMs
    )
  })
  try {
    return await Promise.race([run(), expired])
  } finally {
    clearTimeout(timer)
  }
}

/** Creates the transaction() that a module's services receive. */
export function createRunTransaction(
  module: Module,
  getDatabase?: () => DatabaseConnection | undefined
): RunTransaction {
  return async function transaction<Result>(
    run: () => Promise<Result>,
    options?: z.input<typeof optionsSchema>
  ) {
    callbackSchema.parse(run)
    const { timeoutMs } = optionsSchema.parse(options ?? {})
    const connection = getDatabase?.()
    if (!connection?.transaction) {
      throw new Error(
        `Module ${module.id} requires a database with transaction support`
      )
    }
    const outer = joinable(module, connection)
    if (outer) {
      try {
        return await run()
      } catch (cause) {
        outer.failure ??= { cause }
        throw cause
      }
    }

    let result!: Result
    let committed: Transaction | undefined
    await connection.transaction(async (database) => {
      const { tracked, settle, wrote } = trackCalls(database)
      const transaction: Transaction = {
        connection,
        module,
        database: tracked,
        ended: false,
        parent: current.getStore(),
        afterCommit: [],
      }
      committed = transaction
      try {
        result = await withTimeLimit(module, timeoutMs, () =>
          current.run(transaction, run)
        )
      } finally {
        transaction.ended = true
        await settle()
      }
      if (transaction.failure) {
        throw new Error(
          `A transaction of module ${module.id} was rolled back, because one inside it failed`,
          transaction.failure
        )
      }
      if (wrote()) await markSaved(connection, database)
    })
    if (committed) await runAfterCommit(module, committed)
    return result
  }
}
