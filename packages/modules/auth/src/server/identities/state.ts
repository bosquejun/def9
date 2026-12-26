import {
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto"
import { z } from "zod"

/** How long someone has to finish at the provider. GitHub's codes last as long. */
export const stateMinutes = 10

const flowSchema = z.strictObject({
  /** Makes each state different, even two from the same browser. */
  id: z.string(),
  provider: z.string(),
  returnTo: z.string(),
  /** Whether it adds a way to sign in to the caller's account. */
  connect: z.boolean(),
  expiresAt: z.int(),
})
type Flow = z.output<typeof flowSchema>

/**
 * Works out a value only the holder of the token can. The token is random, so
 * nobody finds it from the values that pass through the provider.
 */
function derive(token: string, use: string, text: string) {
  return createHmac("sha256", token)
    .update(`def9 sign-in ${use}:${text}`)
    .digest("base64url")
}

function matches(actual: string, expected: string) {
  const [first, second] = [Buffer.from(actual), Buffer.from(expected)]
  return first.length === second.length && timingSafeEqual(first, second)
}

/** The secrets of a sign-in, which tie the provider's answer to this browser. */
export function flowSecrets(token: string, state: string) {
  const codeVerifier = derive(token, "verifier", state)
  return {
    codeVerifier,
    codeChallenge: createHash("sha256")
      .update(codeVerifier)
      .digest("base64url"),
    nonce: derive(token, "nonce", state),
  }
}

/**
 * Writes what a sign-in needs later into the state that goes to the provider
 * and back, signed with the token in the browser's cookie. Def9 stores nothing
 * for the visitor, and no other browser can finish what this one started.
 */
export function createState(
  token: string,
  flow: Pick<Flow, "provider" | "returnTo" | "connect">
) {
  const payload = Buffer.from(
    JSON.stringify({
      ...flow,
      id: randomBytes(16).toString("base64url"),
      expiresAt: Date.now() + stateMinutes * 60_000,
    } satisfies Flow)
  ).toString("base64url")
  return `${payload}.${derive(token, "state", payload)}`
}

/** Reads a state back. Null when it expired or another browser started it. */
export function readState(token: string, state: string): Flow | null {
  const [, payload, signature] = /^([\w-]+)\.([\w-]+)$/.exec(state) ?? []
  if (!payload || !signature) return null
  if (!matches(signature, derive(token, "state", payload))) return null
  try {
    const text = Buffer.from(payload, "base64url").toString("utf8")
    const flow = flowSchema.parse(JSON.parse(text))
    return flow.expiresAt > Date.now() ? flow : null
  } catch {
    // Only someone who signed it with their own cookie can get here.
    return null
  }
}
