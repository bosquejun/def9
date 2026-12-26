import { z } from "zod"

function isOrigin(value: string) {
  // A URL may contain a star, but origins are matched exactly.
  if (value.includes("*") || !URL.canParse(value)) return false
  const { origin, protocol } = new URL(value)
  return origin === value && /^https?:$/.test(protocol)
}

/** An origin exactly as browsers send it in the Origin header. */
export const originSchema = z
  .string()
  .refine(
    isOrigin,
    "Expected an origin such as https://admin.example.com, in lowercase and without a path, default port or wildcard"
  )
