import { createRemoteJWKSet, errors, jwtVerify } from "jose"

import { SignInProviderError } from "./provider.ts"

/** Signatures made with a private key. A shared secret never counts. */
const algorithms = [
  "RS256",
  "RS384",
  "RS512",
  "PS256",
  "PS384",
  "PS512",
  "ES256",
  "ES384",
  "ES512",
  "EdDSA",
  "Ed25519",
]

/** What is wrong with the token itself. Anything else is the service's fault. */
const invalidToken = [
  errors.JWTClaimValidationFailed,
  errors.JWTExpired,
  errors.JWTInvalid,
  errors.JWSInvalid,
  errors.JWSSignatureVerificationFailed,
  errors.JOSEAlgNotAllowed,
  errors.JOSENotSupported,
  errors.JWKSNoMatchingKey,
  errors.JWKSMultipleMatchingKeys,
]

/**
 * Checks tokens against the keys a service publishes. The keys are kept, and
 * read again when a token names one that isn't among them.
 */
export function createTokenReader(
  name: string,
  {
    jwksUrl,
    issuer,
    audience,
  }: { jwksUrl: string; issuer: string; audience?: string | string[] }
) {
  const keys = createRemoteJWKSet(new URL(jwksUrl), { timeoutDuration: 5000 })

  /** The token's header and claims, or null when it isn't valid. */
  return async (token: string) => {
    try {
      const { payload, protectedHeader } = await jwtVerify(token, keys, {
        algorithms,
        issuer,
        audience,
        requiredClaims: ["sub", "exp"],
        // Clocks differ a little between servers.
        clockTolerance: 5,
      })
      const { sub } = payload
      if (!sub || sub.length > 255) return null
      return { id: sub, claims: payload, type: protectedHeader.typ }
    } catch (cause) {
      if (invalidToken.some((kind) => cause instanceof kind)) return null
      throw new SignInProviderError(
        "unavailable",
        `Sign-in can't read the public keys of ${name}`,
        { cause }
      )
    }
  }
}
