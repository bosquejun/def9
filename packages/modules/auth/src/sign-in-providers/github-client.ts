import { z } from "zod"

import type { ClientSettings } from "./options.ts"
import type { SignInProviderClient } from "./provider.ts"
import { askProvider, refusalOf, unreadable } from "./request.ts"

const name = "GitHub"

const tokenSchema = z.object({ access_token: z.string().min(1) })
const userSchema = z.object({ id: z.int(), name: z.string().nullish() })
const emailsSchema = z.array(
  z.object({ email: z.string(), primary: z.boolean(), verified: z.boolean() })
)

/** Signs people in through a GitHub OAuth app. */
export function connectGithub({
  clientId,
  clientSecret,
  url,
}: ClientSettings): SignInProviderClient {
  const pages = url ?? "https://github.com"
  const api = url ?? "https://api.github.com"

  const read = (path: string, token: string) =>
    askProvider(name, new URL(path, api).href, {
      headers: {
        accept: "application/vnd.github+json",
        authorization: `Bearer ${token}`,
        "user-agent": "def9-auth",
        "x-github-api-version": "2026-03-10",
      },
    })

  /** The person's main address, if GitHub has checked it. */
  async function readEmail(token: string) {
    const { status, body } = await read("/user/emails", token)
    // Someone who doesn't share their addresses has none, as far as Def9 knows.
    if (status === 403 || status === 404) return null
    const emails = emailsSchema.safeParse(body)
    if (status !== 200 || !emails.success) throw unreadable(name, { status })
    const main = emails.data.find(({ primary }) => primary)
    return main?.verified ? main.email : null
  }

  return {
    // GitHub's sign-in has no nonce. The code verifier ties the code to it.
    authorizationUrl({ returnTo, state, codeChallenge }) {
      const address = new URL("/login/oauth/authorize", pages)
      address.search = new URLSearchParams({
        client_id: clientId,
        redirect_uri: returnTo,
        scope: "user:email",
        state,
        code_challenge: codeChallenge,
        code_challenge_method: "S256",
        // Asks which account, for people who are signed in to several.
        prompt: "select_account",
      }).toString()
      return address.href
    },

    async readProfile({ returnTo, code, codeVerifier }) {
      const answer = await askProvider(
        name,
        new URL("/login/oauth/access_token", pages).href,
        {
          method: "POST",
          headers: { accept: "application/json", "user-agent": "def9-auth" },
          body: new URLSearchParams({
            client_id: clientId,
            client_secret: clientSecret,
            redirect_uri: returnTo,
            code,
            code_verifier: codeVerifier,
          }),
        }
      )
      // GitHub answers a refused code with status 200.
      const refusal = refusalOf(name, answer, {
        bad_verification_code: "code_refused",
        unverified_user_email: "email_not_verified",
      })
      if (refusal) throw refusal
      const token = tokenSchema.safeParse(answer.body)
      if (!token.success) throw unreadable(name, { status: answer.status })
      // The token is only used here. Def9 never stores it.
      const { access_token: accessToken } = token.data
      const [person, email] = await Promise.all([
        read("/user", accessToken),
        readEmail(accessToken),
      ])
      const user = userSchema.safeParse(person.body)
      if (person.status !== 200 || !user.success) {
        throw unreadable(name, { status: person.status })
      }
      return {
        id: String(user.data.id),
        email,
        emailVerified: email !== null,
        name: user.data.name ?? null,
      }
    },
  }
}
