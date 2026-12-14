import { z } from "zod"

/** Session cookie names. The `__Host-` name is the default; the other serves plain-HTTP development when secure cookies are turned off. */
export const sessionCookieNames = Object.freeze({
  secure: "__Host-def9_session",
  insecure: "def9_session",
})

const sessionTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{16,256}$/)

export const sessionEffectSchema = z
  .strictObject({
    token: sessionTokenSchema.describe("Opaque session token for the cookie."),
    expiresAt: z.iso
      .datetime()
      .describe("UTC time when the cookie and its session expire."),
  })
  .nullable()
  .describe(
    "Session cookie change an operation requested: a token to set, or null to clear it."
  )

export type SessionEffect = z.infer<typeof sessionEffectSchema>

/** The cookie name a transport uses for a request, by whether it arrived over HTTPS. */
export function sessionCookieName(secure = true) {
  return secure ? sessionCookieNames.secure : sessionCookieNames.insecure
}

/**
 * Reads the session token from a Cookie header. Over HTTPS only the `__Host-`
 * cookie counts, so a sibling subdomain cannot plant a session. A name sent
 * twice yields no token.
 */
export function readSessionToken(cookie: string | undefined, secure = true) {
  if (!cookie) return undefined
  const names = secure
    ? [sessionCookieNames.secure]
    : [sessionCookieNames.secure, sessionCookieNames.insecure]
  for (const name of names) {
    const prefix = `${name}=`
    const values = cookie
      .split(";")
      .map((part) => part.trim())
      .filter((part) => part.startsWith(prefix))
    if (values.length > 1) return undefined
    if (values.length === 1) {
      return sessionTokenSchema.safeParse(values[0].slice(prefix.length)).data
    }
  }
  return undefined
}

/** Builds the Set-Cookie header value for a session effect. */
export function sessionCookieHeader(effect: SessionEffect, secure = true) {
  const attributes = ["Path=/", "HttpOnly", "SameSite=Lax"]
  if (secure) attributes.push("Secure")
  const name = sessionCookieName(secure)
  if (!effect) return [`${name}=`, "Max-Age=0", ...attributes].join("; ")
  return [
    `${name}=${effect.token}`,
    `Expires=${new Date(effect.expiresAt).toUTCString()}`,
    ...attributes,
  ].join("; ")
}
