import assert from "node:assert/strict"
import { test } from "node:test"

import { createSessionOptions } from "@def9/auth/client"
import { createQueryOptions } from "@def9/client/query"
import { MutationObserver, QueryClient } from "@tanstack/query-core"

import { failure, startLibrary } from "./support/app.ts"

const password = "a long enough password"
const account = { email: "reader@example.test", password }

async function start(t: Parameters<typeof startLibrary>[0]) {
  const { api, setUpAdmin } = await startLibrary(t)
  await setUpAdmin()
  await api.auth.signOut()
  const q = createQueryOptions(api)
  return {
    q,
    session: createSessionOptions(q.auth),
    client: new QueryClient(),
  }
}

test("a visitor's session is null, not an error", async (t) => {
  const { client, session } = await start(t)
  assert.equal(await client.fetchQuery(session.queryOptions()), null)
})

test("signing in and out replaces the session and drops other data", async (t) => {
  const { client, session, q } = await start(t)
  const books = q.library.books.list.queryOptions()
  const current = () => client.getQueryData(session.queryOptions().queryKey)
  await client.fetchQuery(session.queryOptions())

  await client.fetchQuery(books)
  await new MutationObserver(client, session.signUp()).mutate(account)
  const email: string | undefined = current()?.user.email
  assert.equal(email, account.email)
  assert.equal(client.getQueryData(books.queryKey), undefined)

  await client.fetchQuery(books)
  await new MutationObserver(client, session.signOut()).mutate()
  assert.equal(current(), null)
  assert.equal(client.getQueryData(books.queryKey), undefined)

  const { user } = await new MutationObserver(client, session.signIn()).mutate(
    account
  )
  assert.equal(current()?.user.id, user.id)
})

test("a failed sign-in changes nothing", async (t) => {
  const { client, session, q } = await start(t)
  const books = q.library.books.list.queryOptions()
  await client.fetchQuery(session.queryOptions())
  await client.fetchQuery(books)
  const signIn = new MutationObserver(client, session.signIn())
  const error = await failure(signIn.mutate(account))
  assert.equal(error.code, "INVALID_CREDENTIALS")
  assert.ok(client.getQueryData(books.queryKey))
})

test("the cache lets go of a password once its form is gone", async (t) => {
  const { client, session } = await start(t)
  const signUp = new MutationObserver(client, session.signUp())
  const unsubscribe = signUp.subscribe(() => {})
  await signUp.mutate(account)
  unsubscribe()
  await new Promise((resolve) => setTimeout(resolve, 20))
  assert.deepEqual(client.getMutationCache().getAll(), [])
})

test("an expired session leaves nothing of the user behind", async (t) => {
  const { client, session, q } = await start(t)
  const books = q.library.books.list.queryOptions()
  await new MutationObserver(client, session.signUp()).mutate(account)
  await client.fetchQuery(books)
  await session.expire(client)
  assert.equal(client.getQueryData(session.queryOptions().queryKey), null)
  assert.equal(client.getQueryData(books.queryKey), undefined)
})
