import { z } from "zod"

import type { RowOperations } from "../app/providers.ts"
import { UniqueConflictError } from "../data/conflicts.ts"
import { createId } from "../data/id.ts"
import type { ModelReadOptions } from "../data/model-access.ts"
import { idempotencyTable as table } from "./migrations.ts"

const rowSchema = z.object({
  id: z.string().describe("Hash of the caller, tenant, operation and key."),
  run: z.string().describe("The one run of the operation that owns the row."),
  input: z.string().describe("Hash of the input the key was first sent with."),
  status: z.enum(["running", "answered", "unknown"]),
  saved: z.number().describe("1 once a transaction of the run was stored."),
  answer: z.string().nullable(),
  startedAt: z.number(),
  expiresAt: z.number(),
})
type Row = z.infer<typeof rowSchema>
const columns = rowSchema.keyof().options as [keyof Row, ...(keyof Row)[]]

/** Another request can delete an expired row between two steps of a claim. */
const claimTries = 5
const cleanupBatch = 500

/** The rows of requests with a key, in one database. */
export function createKeyStore(database: RowOperations) {
  const { findMany, insert, update, delete: remove } = database
  if (!findMany || !insert || !update || !remove) {
    throw new Error("Idempotency keys need a database with model write support")
  }

  const read = async (options: Omit<ModelReadOptions, "select">) =>
    z
      .array(rowSchema)
      .parse(await findMany(table, { select: columns, ...options }))

  const owned = (id: string, run: string) =>
    [
      ["id", id],
      ["run", run],
    ] as const

  return {
    /**
     * Records a new request, or finds the earlier one with the same key. Of
     * several at once, only one gets the row, because its ID is unique.
     */
    async claim(id: string, input: string, keepMs: number) {
      for (let tries = 0; tries < claimTries; tries++) {
        const now = Date.now()
        const run = createId()
        try {
          await insert(table, {
            id,
            run,
            input,
            status: "running",
            saved: 0,
            answer: null,
            startedAt: now,
            expiresAt: now + keepMs,
          } satisfies Row)
          return { run }
        } catch (error) {
          if (!(error instanceof UniqueConflictError)) throw error
        }
        const [earlier] = await read({ where: [["id", id]], limit: 1 })
        if (!earlier) continue
        if (earlier.expiresAt > now) return { earlier }
        await remove(table, owned(id, earlier.run))
      }
      throw new Error("Could not record the Idempotency-Key")
    },

    /** Keeps the run's answer, unless its time is over and the key was used again. */
    async answer(id: string, run: string, answer: string) {
      await update(table, owned(id, run), { status: "answered", answer })
    },

    /** Records that the run failed halfway, and returns whether it saved anything. */
    async abandon(id: string, run: string) {
      await update(table, owned(id, run), { status: "unknown" })
      const [row] = await read({ where: owned(id, run), limit: 1 })
      return row?.saved === 1
    },

    /** Forgets a run that was refused before it saved anything, so the key works again. */
    async release(id: string, run: string) {
      await remove(table, [...owned(id, run), ["saved", 0]])
    },

    /** Deletes the rows whose time is over. */
    async removeExpired(signal?: AbortSignal) {
      for (;;) {
        signal?.throwIfAborted()
        const now = Date.now()
        const oldest = await read({
          orderBy: [["expiresAt", "asc"]],
          limit: cleanupBatch,
        })
        const [first, ...rest] = oldest.filter((row) => row.expiresAt <= now)
        if (!first) return
        // By run as well, since a request may have claimed the ID again.
        await remove(table, [
          ["id", [first.id, ...rest.map(({ id }) => id)]],
          ["run", [first.run, ...rest.map(({ run }) => run)]],
        ])
        if (rest.length + 1 < cleanupBatch) return
      }
    },
  }
}
