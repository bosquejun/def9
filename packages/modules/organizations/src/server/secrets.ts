import { createHash, randomBytes } from "node:crypto"

/** SHA-256 hex digest an invite is stored and looked up by. */
export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex")
}

/** Creates an opaque invite token and the digest stored for it. */
export function createInviteToken() {
  const token = randomBytes(24).toString("base64url")
  return { token, tokenHash: hashToken(token) }
}
