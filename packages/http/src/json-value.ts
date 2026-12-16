import { z } from "zod"

/** Deep enough for real data, and far below what overflows a recursive reader. */
const maxDepth = 100

/**
 * Whether a value is plain JSON nested at most 100 levels. Walks with a list
 * instead of recursion, because a few kilobytes of brackets can nest deeply
 * enough to overflow the stack.
 */
function isJson(value: unknown) {
  const pending: { value: unknown; depth: number }[] = [{ value, depth: 1 }]
  for (let next = pending.pop(); next; next = pending.pop()) {
    const { value, depth } = next
    if (value === null) continue
    if (typeof value === "string" || typeof value === "boolean") continue
    if (typeof value === "number") {
      if (!Number.isFinite(value)) return false
      continue
    }
    if (typeof value !== "object" || depth > maxDepth) return false
    if (!Array.isArray(value)) {
      const prototype: unknown = Object.getPrototypeOf(value)
      if (prototype !== null && prototype !== Object.prototype) return false
      // Code that copies fields one by one would set the prototype.
      if (Object.hasOwn(value, "__proto__")) return false
    }
    for (const child of Object.values(value)) {
      pending.push({ value: child, depth: depth + 1 })
    }
  }
  return true
}

export const jsonSchema = z.custom<z.core.util.JSONType>(
  isJson,
  "Expected JSON nested at most 100 levels"
)

/** The query parameters as an input object. */
export function queryInput(url: URL) {
  return Object.fromEntries(
    [...url.searchParams].filter(([name]) => name !== "__proto__")
  )
}
