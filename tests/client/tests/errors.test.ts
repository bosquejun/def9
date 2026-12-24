import assert from "node:assert/strict"
import { test } from "node:test"

import { createClient, Def9Error, isError } from "@def9/client"

import { contract, failure, startLibrary } from "./support/app.ts"

/** A client whose server always gives this answer. */
function answering(answer: () => Response | Promise<Response>) {
  return createClient({
    modules: { library: contract },
    baseUrl: "https://app.test",
    fetch: async () => answer(),
  }).library
}

test("isError narrows a declared error and its details", async (t) => {
  const { api, local } = await startLibrary(t)
  const { lend } = api.library
  const error: unknown = await failure(lend({ id: "taken" }))
  assert.ok(isError(error, lend, "ON_LOAN"))
  const until: string = error.details.until
  assert.equal(until, "2030-01-02T03:04:05.000Z")
  assert.equal(error.kind, "conflict")
  assert.equal(error.status, 409)
  assert.equal(error.operation, "library.lend")
  assert.match(error.requestId ?? "", /^req_/)
  assert.equal(isError(error, lend, "NOT_FOUND"), false)
  assert.equal(isError(error, api.library.books.get, "NOT_FOUND"), false)
  assert.equal(isError(new Error("ON_LOAN"), lend, "ON_LOAN"), false)
  // @ts-expect-error The operation doesn't declare this code.
  assert.equal(isError(error, lend, "ON_LOAM"), false)

  // In-process calls fail the same way, with values that skipped JSON.
  const nested: unknown = await failure(local.lend({ id: "taken" }))
  assert.ok(isError(nested, local.lend, "ON_LOAN"))
  const date: Date = nested.details.until
  assert.equal(date.toISOString(), until)
})

test("reports bad input, rate limits and server errors", async (t) => {
  const { api } = await startLibrary(t)
  const { echo, fail, limited } = api.library
  // @ts-expect-error The contract wants a number.
  const invalid: unknown = await failure(echo({ count: "many" }))
  assert.ok(isError(invalid, echo, "VALIDATION_FAILED"))
  assert.deepEqual(invalid.details.issues[0].path, ["count"])

  await limited()
  const refused = await failure(limited())
  assert.equal(refused.code, "RATE_LIMITED")
  assert.ok((refused.retryAfterSeconds ?? 0) > 0)

  const broken = await failure(fail())
  assert.equal(broken.code, "INTERNAL")
  assert.equal(broken.kind, "internal")
  assert.equal(broken.details, undefined)
  assert.doesNotMatch(broken.message, /internal detail/)
})

test("a refusal by an extension keeps its reason, and names the extension", async () => {
  const { lend } = answering(() =>
    Response.json(
      {
        data: null,
        error: {
          code: "EXTENSION_REFUSED",
          message: "Your plan allows 3 loans.",
          details: { extension: "plan-limits.loanLimit" },
          requestId: "req_1",
        },
        meta: null,
      },
      { status: 403 }
    )
  )
  const error: unknown = await failure(lend({ id: "free" }))
  // Every operation can be refused, so no contract declares the code.
  assert.ok(isError(error, lend, "EXTENSION_REFUSED"))
  const extension: string = error.details.extension
  assert.equal(extension, "plan-limits.loanLimit")
  assert.equal(error.message, "Your plan allows 3 loans.")
  assert.equal(error.kind, "forbidden")
})

test("reports an unreachable server and answers that aren't Def9's", async () => {
  const cause = new TypeError("fetch failed")
  const offline = await failure(
    answering(() => {
      throw cause
    }).fail()
  )
  assert.equal(offline.code, "NETWORK_ERROR")
  assert.equal(offline.kind, "unavailable")
  assert.equal(offline.cause, cause)

  const page = (status: number) => () => new Response("<html>", { status })
  const answers: [() => Response, Def9Error["kind"]][] = [
    [page(502), "unavailable"],
    [page(404), "not_found"],
    [page(200), "internal"],
    [() => new Response(null, { status: 204 }), "internal"],
    [() => Response.json({ data: null, error: null, meta: null }), "internal"],
  ]
  for (const [answer, kind] of answers) {
    const error = await failure(answering(answer).fail())
    assert.equal(error.code, "INVALID_RESPONSE")
    assert.equal(error.kind, kind)
  }
  // A list without its page details would break the code that reads them.
  const list = answering(() =>
    Response.json({ data: [], error: null, meta: null })
  ).books.list()
  assert.equal((await failure(list)).code, "INVALID_RESPONSE")
})

test("accepts fields that a newer server adds", async () => {
  const library = answering(() =>
    Response.json({ data: { a: 1 }, error: null, meta: null, trace: "x" })
  )
  assert.deepEqual(await library.fail(), { data: { a: 1 }, meta: null })
})

test("a cancelled call rejects with the signal's reason", async () => {
  const controller = new AbortController()
  const library = createClient({
    modules: { library: contract },
    baseUrl: "https://app.test",
    fetch: (_url, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new Error("cut")))
      }),
  }).library
  const call = library.fail({}, { signal: controller.signal })
  const reason = new Error("left the page")
  setTimeout(() => controller.abort(reason), 5)
  await assert.rejects(call, (error) => error === reason)
})
