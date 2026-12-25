import { defineEnv } from "@def9/core"
import { z } from "zod"

const local = new Set(["localhost", "127.0.0.1", "[::1]"])

/** Only a server on this computer may get the token unencrypted. */
function isSafe(value: string) {
  if (!URL.canParse(value)) return false
  const { protocol, hostname } = new URL(value)
  return protocol === "https:" || (protocol === "http:" && local.has(hostname))
}

export const urlSchema = z
  .string(
    "Set it to your database's REST URL, such as https://example.upstash.io"
  )
  .refine(
    isSafe,
    "Use the database's REST URL, such as https://example.upstash.io"
  )
export const tokenSchema = z
  .string("Set it to your database's REST token")
  .regex(/^[\x21-\x7e]+$/, "Use the database's REST token, without spaces")

/** Environment variables the Upstash stores read. */
export const upstashEnv = defineEnv({
  DEF9_UPSTASH_URL: urlSchema.describe(
    "REST URL of the Upstash Redis database."
  ),
  DEF9_UPSTASH_TOKEN: tokenSchema
    .describe("REST token of the Upstash Redis database, with write access.")
    .meta({ secret: true }),
})
const { DEF9_UPSTASH_URL, DEF9_UPSTASH_TOKEN } = upstashEnv.schema.shape
/** For a config that has the URL and token itself. */
export const optionalEnv = defineEnv({
  DEF9_UPSTASH_URL: DEF9_UPSTASH_URL.optional(),
  DEF9_UPSTASH_TOKEN: DEF9_UPSTASH_TOKEN.optional(),
})

const answerSchema = z.union([
  z.object({ error: z.string() }),
  z.object({ result: z.unknown() }),
])

const requestTimeoutMs = 5_000

/** Sends Redis commands to Upstash's REST API, one per request. */
export function createClient(url: string, token: string) {
  return async function command(...parts: readonly (string | number)[]) {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify(parts),
      // A redirect could take the token to another host.
      redirect: "error",
      signal: AbortSignal.timeout(requestTimeoutMs),
    })
    const answer = answerSchema.safeParse(
      await response.json().catch(() => undefined)
    ).data
    if (answer && "error" in answer) {
      throw new Error(`Upstash refused ${parts[0]}: ${answer.error}`)
    }
    if (!response.ok || !answer) {
      throw new Error(
        `Upstash answered ${parts[0]} with status ${response.status}`
      )
    }
    return answer.result
  }
}
