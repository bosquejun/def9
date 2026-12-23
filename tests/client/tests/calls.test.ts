import assert from "node:assert/strict"
import { test } from "node:test"

import { createClient } from "@def9/client"

import { contract, failure, startLibrary } from "./support/app.ts"

test("calls every resource operation and returns what the server returns", async (t) => {
  const { api, requests } = await startLibrary(t)
  const { books } = api.library
  const { data, meta } = await books.create({ title: "Dune & more?" })
  const title: string = data.title
  assert.equal(title, "Dune & more?")
  assert.equal(meta, null)
  const { id } = data

  assert.deepEqual((await books.get({ id })).data, data)
  assert.deepEqual((await books.getMany({ ids: [id] })).data, [data])
  const updated = await books.update({ id, pages: 412 })
  assert.equal(updated.data.pages, 412)
  assert.deepEqual((await books.remove({ id })).data, { id })
  assert.equal((await failure(books.get({ id }))).code, "NOT_FOUND")

  assert.deepEqual(requests, [
    "POST /api/v1/libraries/books",
    `GET /api/v1/libraries/books/${id}`,
    `GET /api/v1/libraries/books/get-many?ids=${id}`,
    `PATCH /api/v1/libraries/books/${id}`,
    `DELETE /api/v1/libraries/books/${id}`,
    `GET /api/v1/libraries/books/${id}`,
  ])
  // @ts-expect-error The contract requires a title.
  assert.equal((await failure(books.create({}))).code, "VALIDATION_FAILED")
  // @ts-expect-error The contract doesn't declare this operation.
  assert.equal(api.library.missing, undefined)
  // @ts-expect-error A webhook is for the service that sends it.
  assert.equal(api.library.returned, undefined)
})

test("a resource's owner is only in the results that declare it", async (t) => {
  const { api, setUpAdmin } = await startLibrary(t)
  const { user } = (await setUpAdmin()).data
  const { reviews, signedReviews } = api.library
  const { data: review } = await reviews.create({ text: "Good" })
  // @ts-expect-error The entity leaves the author out.
  assert.equal(review.authorId, undefined)
  assert.equal("authorId" in review, false)
  const { id } = review
  const { data: signed } = await signedReviews.get({ id })
  const authorId: string = signed.authorId
  assert.equal(authorId, user.id)
  assert.deepEqual({ ...review, authorId }, signed)

  for (const forged of [
    // @ts-expect-error The author comes from the caller, never the input.
    reviews.create({ text: "Forged", authorId: "usr_1" }),
    // @ts-expect-error The same goes for an author that results show.
    signedReviews.update({ id, authorId: "usr_1" }),
  ]) {
    assert.equal((await failure(forged)).code, "VALIDATION_FAILED")
  }
})

test("follows pages with the cursor", async (t) => {
  const { api } = await startLibrary(t)
  for (const title of ["a", "b", "c"]) await api.library.books.create({ title })
  const first = await api.library.books.list({ limit: 2 })
  assert.equal(first.data.length, 2)
  assert.equal(first.meta.pagination.hasMore, true)
  const cursor: string | null = first.meta.pagination.nextCursor
  assert.ok(cursor)
  const last = await api.library.books.list({ limit: 2, cursor })
  assert.equal(last.data.length, 1)
  assert.deepEqual(last.meta.pagination, { nextCursor: null, hasMore: false })
})

test("query inputs arrive as the server would get them in process", async (t) => {
  const { api, local } = await startLibrary(t)
  const inputs: Parameters<typeof api.library.echo>[0][] = [
    undefined,
    {},
    { text: "5", count: 5, exact: false },
    { text: "", count: -1.5e-7, exact: true },
    { text: "true & ünï=+ %20", tags: ["a,b", "c&d", ""] },
    { tags: ["one"], sizes: [1] },
    { tags: [], sizes: [] },
    { sizes: [1, 2.5], level: 5 },
    { level: "all", after: new Date(0), text: undefined },
  ]
  for (const input of inputs) {
    const remote = await api.library.echo(input)
    const expected = await local.echo(input)
    assert.equal(remote.data.received, expected.data.received)
  }
})

test("types and returns a date as the text JSON carries", async (t) => {
  const { api } = await startLibrary(t)
  const { data } = await api.library.echo()
  const at: string = data.at
  assert.equal(at, "2030-01-02T03:04:05.000Z")
})

test("writes an ID into the path without changing the route", async (t) => {
  const { api, requests } = await startLibrary(t)
  for (const id of ["a/b?c#d", "%2e%2e", "ü n", "..."]) {
    assert.deepEqual((await api.library.lend({ id, days: 3 })).data, {
      id,
      days: 3,
    })
  }
  requests.length = 0
  for (const id of ["", ".", "..", "\ud800"]) {
    const error = await failure(api.library.books.remove({ id }))
    assert.equal(error.code, "VALIDATION_FAILED", JSON.stringify(id))
    assert.equal(error.status, undefined)
  }
  assert.deepEqual(requests, [])
})

test("refuses a query input that a URL can't carry", async (t) => {
  const { api, requests } = await startLibrary(t)
  const refused = [{ text: null }, { count: NaN }, { text: {} }, { tags: [""] }]
  for (const input of refused) {
    // @ts-expect-error Some of these break the contract's types too.
    const error = await failure(api.library.echo(input))
    assert.equal(error.code, "VALIDATION_FAILED")
  }
  assert.deepEqual(requests, [])
})

test("sends cookies, API keys and headers", async (t) => {
  const { api, address, modules, setUpAdmin } = await startLibrary(t)
  assert.equal((await failure(api.auth.getSession())).code, "UNAUTHENTICATED")
  await setUpAdmin()
  const { user } = (await api.auth.getSession()).data
  assert.equal(user.email, "admin@example.test")

  const { key } = (await api.auth.createApiKey({ name: "script", roleIds: [] }))
    .data
  let calls = 0
  const script = createClient({
    modules,
    baseUrl: `${address}/`,
    async headers() {
      calls += 1
      return { authorization: `Bearer ${key}` }
    },
  })
  // A key isn't a person, so the app knows it but refuses it a session.
  const refused = await failure(script.auth.getSession())
  assert.notEqual(refused.code, "UNAUTHENTICATED")
  const anonymous = await failure(
    script.auth.getSession({}, { headers: { authorization: "" } })
  )
  assert.equal(anonymous.code, "UNAUTHENTICATED")
  assert.equal(calls, 2)
})

test("checks its options", async () => {
  const modules = { library: contract }
  for (const baseUrl of ["example.com", "//example.com", "ftp://a", "/a?b"]) {
    assert.throws(() => createClient({ modules, baseUrl }), /Expected an http/)
  }
  assert.throws(
    // @ts-expect-error A client takes contracts.
    () => createClient({ modules: { library: {} } }),
    /Expected a contract/
  )
  const urls: string[] = []
  const api = createClient({
    modules,
    baseUrl: "/backend/",
    async fetch(url) {
      urls.push(String(url))
      return Response.json({ data: {}, error: null, meta: null })
    },
  })
  await api.library.fail()
  assert.deepEqual(urls, ["/backend/api/v1/libraries/fail"])
  await assert.rejects(
    createClient({ modules }).library.fail(),
    /Set baseUrl in createClient/
  )
})
