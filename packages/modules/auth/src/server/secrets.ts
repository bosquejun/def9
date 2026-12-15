import { createHash, randomBytes } from "node:crypto"

/** SHA-256 hex digest used to store and look up session tokens, API keys and other secrets. */
export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex")
}

/** Creates an opaque session token and the digest that identifies its session. */
export function createSessionToken() {
  const token = randomBytes(32).toString("base64url")
  return { token, tokenHash: hashToken(token) }
}

/** API keys carry a prefix so secret scanners can recognize them. */
export const apiKeyPrefix = "def9_"

export function createKey() {
  const key = `${apiKeyPrefix}${randomBytes(32).toString("base64url")}`
  return { key, keyHash: hashToken(key) }
}
