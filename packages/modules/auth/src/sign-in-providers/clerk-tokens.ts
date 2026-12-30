import { z } from "zod"

import { SignInProviderError, type ProviderTokensClient } from "./provider.ts"
import { askProvider, unreadable } from "./request.ts"
import { createTokenReader } from "./token-reader.ts"

const name = "Clerk"

/** The version of Clerk's API whose answers this file reads. */
const apiVersion = "2025-11-10"

/**
 * Claims of a session token. Clerk signs its other tokens with the same key,
 * and only this kind has a session ID.
 */
const claimsSchema = z.object({
  sub: z.string().startsWith("user_"),
  sid: z.string().min(1),
  azp: z.string().optional(),
  sts: z.string().optional(),
})

const userSchema = z.object({
  id: z.string(),
  first_name: z.string().nullish(),
  last_name: z.string().nullish(),
  primary_email_address_id: z.string().nullable(),
  email_addresses: z.array(
    z.object({
      id: z.string().nullish(),
      email_address: z.string(),
      verification: z.object({ status: z.string() }).nullish(),
    })
  ),
})

/** Checks the session tokens Clerk gives to a frontend. */
export function connectClerkTokens({
  issuer,
  secretKey,
  authorizedParties,
  url,
}: {
  issuer: string
  secretKey: string
  authorizedParties: string[] | undefined
  url: string | undefined
}): ProviderTokensClient {
  const read = createTokenReader(name, {
    jwksUrl: new URL("/.well-known/jwks.json", url ?? issuer).href,
    issuer,
  })
  const api = url ?? "https://api.clerk.com"

  async function readProfile(id: string) {
    const { status, body } = await askProvider(
      name,
      new URL(`/v1/users/${encodeURIComponent(id)}`, api).href,
      {
        headers: {
          accept: "application/json",
          authorization: `Bearer ${secretKey}`,
          "clerk-api-version": apiVersion,
        },
      }
    )
    if (status === 404) {
      throw new SignInProviderError("code_refused", "Clerk has no such user")
    }
    const user = userSchema.safeParse(body)
    if (status !== 200 || !user.success || user.data.id !== id) {
      throw unreadable(name, { status })
    }
    const { email_addresses, primary_email_address_id, first_name, last_name } =
      user.data
    const primary =
      primary_email_address_id === null
        ? undefined
        : email_addresses.find((email) => email.id === primary_email_address_id)
    return {
      id,
      email: primary?.email_address ?? null,
      emailVerified: primary?.verification?.status === "verified",
      name: [first_name, last_name].filter(Boolean).join(" ") || null,
    }
  }

  return {
    async verify(token) {
      const valid = await read(token)
      // An OAuth access token, which a person gave to some other app.
      if (!valid || valid.type?.toLowerCase().endsWith("at+jwt")) return null
      const claims = claimsSchema.safeParse(valid.claims)
      if (!claims.success) return null
      const { sub: id, azp, sts } = claims.data
      // Clerk still wants something from them, such as choosing an organization.
      if (sts === "pending") return null
      // Clerk leaves azp out when the browser didn't say where it was.
      if (azp && authorizedParties && !authorizedParties.includes(azp)) {
        return null
      }
      return { id, readProfile: () => readProfile(id) }
    },
  }
}
