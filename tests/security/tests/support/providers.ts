import type { TestContext } from "node:test"

import { github, google } from "@def9/auth"
import { startSignInProviders, type FakeAccount } from "@def9/test-support"
import { z } from "zod"

import type { Server } from "./app.ts"

/** The app's own page, which people come back to from a provider. */
export const returnTo = "https://app.example.test/sign-in/return"

/** Google and GitHub to sign in with, connected to a stand-in for both. */
export async function startProviders(t: TestContext) {
  const providers = await startSignInProviders()
  t.after(() => providers.close())
  providers.returnAddresses.add(returnTo)
  return {
    ...providers,
    signInWith: [
      google(providers.options("google")),
      github(providers.options("github")),
    ],
  }
}

export const start = "/api/v1/auth/provider-sign-in"
export const connect = "/api/v1/auth/identities/connect"
export const finish = "/api/v1/auth/provider-sign-in/finish"

/**
 * Goes to Google and agrees there, without coming back yet. Returns what
 * Google adds to the address, and the headers of the browser that left.
 */
export async function leaveForGoogle(
  server: Server,
  account: FakeAccount,
  {
    headers = {},
    path = start,
  }: { headers?: Record<string, string>; path?: string } = {}
) {
  const started = await server.must("POST", path, {
    headers,
    body: { provider: "google", returnTo },
  })
  const { url } = z.object({ url: z.string() }).parse(started.data)
  return {
    setCookie: started.setCookie,
    headers: started.setCookie ? started.session : headers,
    back: server.providers.agree("google", url, account),
  }
}
