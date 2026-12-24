import { createHash } from "node:crypto"

/** A short name for a request, the same for the same values. */
export const fingerprint = (value: unknown) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex").slice(0, 40)
