import { connectOpenId } from "./openid-client.ts"
import type { ClientSettings } from "./options.ts"

/** Signs people in through Google's OpenID Connect endpoints. */
export function connectGoogle({ clientId, clientSecret, url }: ClientSettings) {
  const pages = url ?? "https://accounts.google.com"
  const api = url ?? "https://oauth2.googleapis.com"
  return connectOpenId({
    name: "Google",
    clientId,
    clientSecret,
    issuers: ["https://accounts.google.com", "accounts.google.com"],
    pageUrl: new URL("/o/oauth2/v2/auth", pages).href,
    tokenUrl: new URL("/token", api).href,
    // Asks which account, for people who are signed in to several.
    prompt: "select_account",
  })
}
