import { createHash } from "node:crypto"

import type { DatabaseConnection } from "../app/providers.ts"
import type { ResolvedTenant } from "../app/tenant.ts"
import type { Actor, InvokeResult } from "../server/api.ts"
import { whileRunning } from "./marker.ts"
import { createKeyStore } from "./store.ts"

/** After this long without an answer, a repeat no longer waits for the first request. */
const slowMs = 60_000

/** Sorts the fields of every object, so their order doesn't make another input. */
function sortFields(_name: string, value: unknown) {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return value
  }
  return Object.fromEntries(
    Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1))
  )
}

const hash = (value: unknown) =>
  createHash("sha256")
    .update(JSON.stringify(value, sortFields) ?? "")
    .digest("hex")

/** Whether the handler gave this answer, so a repeat gets it too. */
function isFinal(result: InvokeResult) {
  return (
    result.kind === "success" ||
    result.kind === "operation_error" ||
    // One that failed before the operation didn't let it run.
    (result.kind === "extension_failed" && !result.before)
  )
}

/**
 * Runs an operation for the first request with a key, and answers every later
 * one with what the first got. While the key is kept, the operation never runs
 * again for it, even when nobody can tell how the first run ended.
 */
export async function runOnce(
  request: {
    connection: DatabaseConnection
    keepMs: number
    key: string
    /** A key belongs to one caller, tenant and operation. */
    actor: Actor | null
    tenant: ResolvedTenant | undefined
    operation: string
    input: unknown
    onUnsaved: (error: unknown) => void
  },
  run: () => Promise<InvokeResult>
): Promise<InvokeResult> {
  const { connection, actor, tenant, operation, key } = request
  const store = createKeyStore(connection)
  const id = hash([actor, tenant?.id ?? null, operation, key])
  const input = hash(request.input)
  const claim = await store.claim(id, input, request.keepMs)

  if (claim.earlier) {
    const { earlier } = claim
    if (earlier.input !== input) return { kind: "idempotency_key_reused" }
    if (earlier.status === "answered" && earlier.answer !== null) {
      const answer = JSON.parse(earlier.answer) as InvokeResult
      return { ...answer, replayed: true }
    }
    return earlier.status === "running" &&
      Date.now() - earlier.startedAt < slowMs
      ? { kind: "request_in_progress" }
      : { kind: "outcome_unknown", saved: earlier.saved === 1 }
  }

  let result: InvokeResult
  try {
    result = await whileRunning({ connection, id, run: claim.run }, run)
  } catch (cause) {
    let saved: boolean | null = null
    try {
      saved = await store.abandon(id, claim.run)
    } catch (error) {
      request.onUnsaved(error)
    }
    return { kind: "outcome_unknown", saved, cause }
  }
  try {
    if (isFinal(result)) {
      await store.answer(id, claim.run, JSON.stringify(result))
    } else {
      await store.release(id, claim.run)
    }
  } catch (error) {
    // This caller still gets the answer. A repeat learns that it's unknown.
    request.onUnsaved(error)
  }
  return result
}
