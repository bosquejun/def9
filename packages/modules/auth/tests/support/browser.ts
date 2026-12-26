import assert from "node:assert/strict"

import auth, { github, google, type AuthOptions } from "@def9/auth"
import {
  startSignInProviders,
  type FakeAccount,
  type ProviderId,
} from "@def9/test-support"

import { startApp } from "./app.ts"

/** The page of the app that people come back to. */
export const returnTo = "https://example.test/sign-in/return"

type App = Awaited<ReturnType<typeof startApp>>

/** Starts an app that people sign in to with stand-ins for Google and GitHub. */
export async function startWithProviders(
  options: Partial<AuthOptions> = {},
  settings: { shared?: string; setup?: boolean } = {}
) {
  const providers = await startSignInProviders()
  providers.returnAddresses.add(returnTo)
  const app = await startApp(
    auth({
      signInWith: [
        google(providers.options("google")),
        github(providers.options("github")),
      ],
      ...options,
    }),
    settings.shared,
    { setup: settings.setup }
  )
  return {
    ...app,
    providers,
    async close() {
      await app.close()
      await providers.close()
    },
  }
}
export type ProviderApp = Awaited<ReturnType<typeof startWithProviders>>

/** Someone's browser, which keeps the cookie it's given between requests. */
export function openBrowser(app: App, ip = "192.0.2.10") {
  let cookie: string | undefined

  async function call(path: string, method = "GET", body?: unknown) {
    const response = await app.call(path, {
      method,
      body: body ?? (method === "GET" ? undefined : {}),
      headers: cookie ? { cookie } : {},
      ip,
    })
    if (response.cookie) {
      const [pair = ""] = response.cookie.split(";")
      cookie = pair.endsWith("=") ? undefined : pair
    }
    return response
  }

  /** Sends a request that has to work, and returns its data. */
  async function must(path: string, method = "GET", body?: unknown) {
    const response = await call(path, method, body)
    assert.equal(response.status, 200, JSON.stringify(response.body.error))
    return response.body.data
  }

  /** Sends a request that has to fail, and returns its error. */
  async function refused(path: string, method = "GET", body?: unknown) {
    const { body: answer } = await call(path, method, body)
    assert.ok(answer.error, `${method} ${path} should have failed`)
    return answer.error as { code: string; message: string }
  }

  return {
    call,
    must,
    refused,
    get cookie() {
      return cookie
    },
    /** Copies the cookie, as someone who got hold of it could. */
    take(other: { cookie: string | undefined }) {
      cookie = other.cookie
    },

    /** Goes to the provider and agrees there. Returns what comes back. */
    async visit(
      { providers }: ProviderApp,
      provider: ProviderId,
      account: FakeAccount,
      path = "/provider-sign-in"
    ) {
      const { url } = await must(path, "POST", { provider, returnTo })
      return providers.agree(provider, url, account)
    },
  }
}
export type Browser = ReturnType<typeof openBrowser>

export const finish = "/provider-sign-in/finish"

/** Signs in with a provider from start to end. */
export async function signInWith(
  app: ProviderApp,
  browser: Browser,
  provider: ProviderId,
  account: FakeAccount
) {
  const back = await browser.visit(app, provider, account)
  return browser.must(finish, "POST", back)
}
