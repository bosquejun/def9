import assert from "node:assert/strict"
import { test } from "node:test"
import { createClient } from "@def9/client"
import { createQueryOptions } from "@def9/client/query"
import { QueryClient, MutationObserver } from "@tanstack/query-core"
import { contract } from "./support/app.ts"

test("query options bind requests and cache entries to one tenant across switches", async () => {
  let tenant: string | undefined = "alpha"
  const seen: (string | null)[] = []
  const api = createClient({
    modules: { library: contract },
    tenant: () => tenant,
    fetch: async (_url, init) => {
      const id = new Headers(init?.headers).get("def9-tenant")
      seen.push(id)
      return Response.json({
        data: { title: id },
        error: null,
        meta: { pagination: { nextCursor: null, hasMore: false } },
      })
    },
  })
  const books = createQueryOptions(api).library.books
  const client = new QueryClient()
  const input = { id: "same" }
  const first = books.get.queryOptions(input)
  const pages = books.list.infiniteQueryOptions()
  const create = books.create.mutationOptions()
  assert.deepEqual(first.queryKey, books.get.queryKey(input))
  tenant = "beta"
  await client.fetchQuery(first)
  await client.fetchInfiniteQuery(pages)
  await new MutationObserver(client, create).mutate({ title: "A" })
  assert.deepEqual(seen, ["alpha", "alpha", "alpha"])
  assert.equal(client.getQueryData(books.get.queryKey(input)), undefined)
  assert.equal(
    client.getQueryData(books.list.infiniteQueryOptions().queryKey),
    undefined
  )
  assert.equal(
    (await client.fetchQuery(books.get.queryOptions(input))).title,
    "beta"
  )
  assert.equal(client.getQueryData(first.queryKey)?.title, "alpha")
  tenant = undefined
  const missing = books.get.queryOptions(input)
  tenant = "alpha"
  await client.fetchQuery(missing)
  assert.equal(seen.at(-1), null)
  await api.library.books.get(input)
  assert.equal(seen.at(-1), "alpha")
})
