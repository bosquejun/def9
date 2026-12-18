import assert from "node:assert/strict"
import { test } from "node:test"

import { createClient, Def9Error } from "@def9/client"
import { createQueryOptions } from "@def9/client/query"
import {
  InfiniteQueryObserver,
  MutationObserver,
  QueryClient,
  QueryObserver,
} from "@tanstack/query-core"

import { contract, startLibrary } from "./support/app.ts"

test("queries hold typed data that the cache can read and change", async (t) => {
  const { api } = await startLibrary(t)
  const { books } = createQueryOptions(api).library
  const { id } = (await api.library.books.create({ title: "Dune" })).data
  const client = new QueryClient()

  const options = books.get.queryOptions({ id })
  const title: string = (await client.fetchQuery(options)).title
  assert.equal(title, "Dune")
  assert.deepEqual(options.queryKey, [
    "library",
    "books",
    "get",
    { type: "query", input: { id } },
  ])
  client.setQueryData(options.queryKey, (book) =>
    book ? { ...book, title: "Dune Messiah" } : undefined
  )
  // @ts-expect-error The key knows what its query holds.
  client.setQueryData(books.get.queryKey({ id: "other" }), { title: 1 })
  assert.equal(client.getQueryData(options.queryKey)?.title, "Dune Messiah")

  // A query with pages keeps its metadata.
  const page = await client.fetchQuery(books.list.queryOptions())
  assert.equal(page.data.length, 1)
  assert.equal(page.meta.pagination.hasMore, false)

  // @ts-expect-error A mutation has no query options.
  assert.equal(books.create.queryOptions, undefined)
  // @ts-expect-error A query without pages has no infinite query.
  assert.equal(books.get.infiniteQueryOptions, undefined)
})

test("an infinite query follows the cursor to the last page", async (t) => {
  const { api } = await startLibrary(t)
  for (const title of ["a", "b", "c"]) await api.library.books.create({ title })
  const { list } = createQueryOptions(api).library.books
  const client = new QueryClient()
  // Both kinds of query can hold the same input without mixing their data.
  await client.fetchQuery(list.queryOptions({ limit: 2 }))
  const observer = new InfiniteQueryObserver(
    client,
    list.infiniteQueryOptions({ limit: 2 })
  )
  t.after(observer.subscribe(() => {}))
  await observer.refetch()
  assert.equal(observer.getCurrentResult().hasNextPage, true)
  const { data, hasNextPage } = await observer.fetchNextPage()
  assert.deepEqual(
    data?.pages.map((page) => page.data.length),
    [2, 1]
  )
  assert.equal(hasNextPage, false)
  // @ts-expect-error TanStack Query supplies the cursor.
  list.infiniteQueryOptions({ cursor: "x" })
})

test("a mutation refreshes its module's queries, even with its own onSuccess", async (t) => {
  const { api, requests } = await startLibrary(t)
  const { library, auth } = createQueryOptions(api)
  const client = new QueryClient()
  const observer = new QueryObserver(client, library.books.list.queryOptions())
  const loaded = new Promise<void>((resolve) => {
    t.after(
      observer.subscribe(({ data }) => {
        if (data?.data.length === 1) resolve()
      })
    )
  })
  await observer.refetch()
  client.setQueryData(auth.getSession.queryKey({}), undefined)

  let created = ""
  const mutation = new MutationObserver(client, {
    ...library.books.create.mutationOptions(),
    onSuccess: (book) => {
      created = book.title
    },
  })
  await mutation.mutate({ title: "Dune" })
  assert.equal(created, "Dune")
  await loaded

  requests.length = 0
  await new MutationObserver(
    client,
    library.books.create.mutationOptions({ invalidate: false })
  ).mutate({ title: "Emma" })
  await new Promise((resolve) => setTimeout(resolve, 20))
  assert.deepEqual(requests, ["POST /api/v1/libraries/books"])
})

test("retries lost connections and server errors, but not refusals", async () => {
  const attempts = async (status: number | undefined, retries?: number) => {
    let count = 0
    const api = createClient({
      modules: { library: contract },
      baseUrl: "https://app.test",
      async fetch() {
        count += 1
        if (status === undefined) throw new TypeError("fetch failed")
        return new Response("", { status })
      },
    })
    const { library } = createQueryOptions(api, { retries })
    await assert.rejects(
      new QueryClient().fetchQuery({
        ...library.fail.queryOptions(),
        retryDelay: 0,
      }),
      Def9Error
    )
    return count
  }
  assert.equal(await attempts(undefined, 2), 3)
  assert.equal(await attempts(500, 2), 3)
  assert.equal(await attempts(503, 2), 3)
  for (const status of [400, 401, 403, 404, 409, 429]) {
    assert.equal(await attempts(status, 2), 1, String(status))
  }
  // Node has no window, so this counts as a server.
  assert.equal(await attempts(500), 1)
})

test("cancelling a query aborts its request", async () => {
  let aborted = false
  const api = createClient({
    modules: { library: contract },
    baseUrl: "https://app.test",
    fetch: (_url, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          aborted = true
          reject(new Error("cut"))
        })
      }),
  })
  const client = new QueryClient()
  const options = createQueryOptions(api).library.fail.queryOptions()
  const query = client.fetchQuery(options).catch(() => {})
  await new Promise((resolve) => setTimeout(resolve, 5))
  await client.cancelQueries({ queryKey: options.queryKey })
  await query
  assert.equal(aborted, true)
})
