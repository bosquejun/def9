import assert from "node:assert/strict"
import { test, type TestContext } from "node:test"

import { google } from "@def9/auth"
import { createSessionOptions } from "@def9/auth/client"
import { createQueryOptions } from "@def9/client/query"
import { startSignInProviders } from "@def9/test-support"
import { QueryClient } from "@tanstack/query-core"

import { failure, startLibrary } from "./support/app.ts"

const returnTo = "https://app.example.test/sign-in/return"
const finishing = "POST /api/v1/auth/provider-sign-in/finish"

async function start(t: TestContext) {
  const providers = await startSignInProviders()
  t.after(() => providers.close())
  const library = await startLibrary(t, {
    signInWith: [google(providers.options("google"))],
  })
  const { api, requests } = library
  await library.setUpAdmin()
  await api.auth.signOut()
  const q = createQueryOptions(api)
  const account = providers.addAccount("google", { email: "ada@example.test" })
  return {
    q,
    session: createSessionOptions(q.auth),
    client: new QueryClient(),
    providers,
    /** Goes to Google and back, with what it adds to the address. */
    async visit() {
      const { data } = await api.auth.startProviderSignIn({
        provider: "google",
        returnTo,
      })
      return providers.agree("google", data.url, account)
    },
    /** How often the browser asked the app to finish. */
    asked: () => requests.filter((request) => request === finishing).length,
  }
}

test("coming back from a provider signs in, and drops the visitor's data", async (t) => {
  const { client, session, q, visit } = await start(t)
  const books = q.library.books.list.queryOptions()
  assert.equal(await client.fetchQuery(session.queryOptions()), null)
  await client.fetchQuery(books)

  const { user } = await session.finishProviderSignIn(client, await visit())
  const email: string = user.email
  assert.equal(email, "ada@example.test")
  const current = client.getQueryData(session.queryOptions().queryKey)
  assert.equal(current?.user.id, user.id)
  assert.equal(client.getQueryData(books.queryKey), undefined)
  assert.deepEqual(client.getMutationCache().getAll(), [])
})

test("finishing twice asks once, since the code only works once", async (t) => {
  const { client, session, visit, asked } = await start(t)
  // React runs an effect twice in development.
  const back = await visit()
  const [first, second] = await Promise.all([
    session.finishProviderSignIn(client, back),
    session.finishProviderSignIn(client, back),
  ])
  assert.equal(first, second)
  assert.equal(await session.finishProviderSignIn(client, back), first)
  assert.equal(asked(), 1)

  // Another visitor, on a server that renders pages, has a client of their own.
  const other = session.finishProviderSignIn(new QueryClient(), back)
  assert.equal((await failure(other)).code, "SIGN_IN_EXPIRED")
  assert.equal(asked(), 2)
})

test("a sign-in that failed can be finished again", async (t) => {
  const { client, session, visit, providers } = await start(t)
  const back = await visit()
  providers.faults.failures = 1
  const error = await failure(session.finishProviderSignIn(client, back))
  assert.equal(error.code, "PROVIDER_UNAVAILABLE")
  const { user } = await session.finishProviderSignIn(client, back)
  assert.equal(user.email, "ada@example.test")
})
