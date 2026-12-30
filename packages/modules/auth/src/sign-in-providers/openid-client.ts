import { z } from "zod"

import type { ProviderPageClient } from "./provider.ts"
import { askProvider, refusalOf, unreadable } from "./request.ts"

const tokenSchema = z.object({ id_token: z.string() })

/** What a provider says about the person, in the middle part of the ID token. */
const claimsSchema = z.object({
  iss: z.string(),
  aud: z.string(),
  exp: z.number(),
  nonce: z.string().optional(),
  sub: z.string().min(1),
  email: z.string().optional(),
  // Google documents a boolean and has also sent the text "true".
  email_verified: z.union([z.boolean(), z.string()]).optional(),
  name: z.string().optional(),
})

function readClaims(idToken: string) {
  const payload = idToken.split(".")[1] ?? ""
  try {
    const text = Buffer.from(payload, "base64url").toString("utf8")
    return claimsSchema.safeParse(JSON.parse(text)).data
  } catch {
    return undefined
  }
}

/**
 * Signs people in at a provider that keeps to OpenID Connect, where an ID token
 * says who they are.
 */
export function connectOpenId({
  name,
  clientId,
  clientSecret,
  issuers,
  pageUrl,
  tokenUrl,
  prompt,
}: {
  name: string
  clientId: string
  clientSecret: string
  /** Every way the provider writes its own name in an ID token. */
  issuers: readonly string[]
  pageUrl: string
  tokenUrl: string
  prompt?: string
}): ProviderPageClient {
  return {
    authorizationUrl({ returnTo, state, codeChallenge, nonce }) {
      const address = new URL(pageUrl)
      address.search = new URLSearchParams({
        client_id: clientId,
        redirect_uri: returnTo,
        response_type: "code",
        scope: "openid email profile",
        state,
        nonce,
        code_challenge: codeChallenge,
        code_challenge_method: "S256",
        ...(prompt === undefined ? {} : { prompt }),
      }).toString()
      return address.href
    },

    async readProfile({ returnTo, code, codeVerifier, nonce }) {
      const answer = await askProvider(name, tokenUrl, {
        method: "POST",
        headers: { accept: "application/json" },
        body: new URLSearchParams({
          grant_type: "authorization_code",
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: returnTo,
          code,
          code_verifier: codeVerifier,
        }),
      })
      const refusal = refusalOf(name, answer, { invalid_grant: "code_refused" })
      if (refusal) throw refusal
      const { status } = answer
      const token = tokenSchema.safeParse(answer.body)
      const claims = token.success && readClaims(token.data.id_token)
      if (!claims) throw unreadable(name, { status })
      // The token came from the provider itself over HTTPS, in answer to the client
      // secret, so its signature adds nothing. What it is for still counts.
      if (
        !issuers.includes(claims.iss) ||
        claims.aud !== clientId ||
        claims.nonce !== nonce ||
        claims.exp * 1000 <= Date.now()
      ) {
        throw unreadable(name, {
          status,
          problem: "The ID token isn't for this sign-in",
        })
      }
      return {
        id: claims.sub,
        email: claims.email ?? null,
        emailVerified: String(claims.email_verified) === "true",
        name: claims.name ?? null,
      }
    },
  }
}
