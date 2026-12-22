import assert from "node:assert/strict"
import { test } from "node:test"

import { Def9Error } from "@def9/core"
import { mountFastify } from "@def9/fastify"
import { createOpenApiDocument, createRestAdapter } from "@def9/http"
import fastify from "fastify"

import { shelf, startShelf } from "./support/shelf.ts"

const failsWith = (code: string) => (failure: unknown) =>
  failure instanceof Def9Error && failure.code === code

test("app.api() runs a resource's operations against its model", async () => {
  const app = await startShelf()
  try {
    const { items } = app.api(shelf).as({ id: "ann" })
    const { data: first } = await items.create({ title: "First" })
    assert.match(first.id, /^itm_/)
    assert.equal(first.ownerId, "ann")
    assert.equal(first.votes, 0)
    assert.equal("secret" in first, false)
    const { data: second } = await items.create({ title: "Second" })

    assert.deepEqual((await items.get({ id: first.id })).data, first)
    const many = await items.getMany({
      ids: [second.id, "malformed", first.id, second.id],
    })
    assert.deepEqual(
      many.data.map(({ title }) => title),
      ["Second", "First"]
    )
    const page = await items.list({ limit: 1 })
    assert.equal(page.data.length, 1)
    const rest = await items.list({
      cursor: page.meta.pagination.nextCursor ?? undefined,
    })
    assert.equal(rest.data.length, 1)
    assert.notEqual(rest.data[0].id, page.data[0].id)

    const { data: updated } = await items.update({
      id: first.id,
      title: "Renamed",
    })
    assert.equal(updated.title, "Renamed")
    assert.equal(updated.ownerId, "ann")
    assert.deepEqual((await items.remove({ id: first.id })).data, {
      id: first.id,
    })
    for (const id of [first.id, "malformed"]) {
      await assert.rejects(items.get({ id }), failsWith("NOT_FOUND"))
      await assert.rejects(items.remove({ id }), failsWith("NOT_FOUND"))
    }
    await assert.rejects(
      // @ts-expect-error The owner comes from the caller, never the input.
      items.create({ title: "Forged", ownerId: "ben" }),
      failsWith("VALIDATION_FAILED")
    )
  } finally {
    await app.close()
  }
})

test("a policy hides rows outside the scope and refuses changes inside it", async () => {
  const app = await startShelf({ mod: ["shelf:moderate"] })
  try {
    const as = (id: string) => app.api(shelf).as({ id }).items
    const { data: own } = await as("ann").create({ title: "Ann's" })
    const { data: shared } = await as("shared-owner").create({ title: "Ours" })

    // Another user's row looks missing, whatever the operation.
    const ben = as("ben")
    await assert.rejects(ben.get({ id: own.id }), failsWith("NOT_FOUND"))
    await assert.rejects(
      ben.update({ id: own.id, title: "Taken" }),
      failsWith("NOT_FOUND")
    )
    await assert.rejects(ben.remove({ id: own.id }), failsWith("NOT_FOUND"))
    const ids = [own.id, shared.id]
    assert.deepEqual((await ben.getMany({ ids })).data, [shared])
    assert.deepEqual((await ben.list()).data, [shared])

    // A readable row can still refuse changes.
    await assert.rejects(
      ben.update({ id: shared.id, title: "Taken" }),
      failsWith("FORBIDDEN")
    )
    await assert.rejects(ben.remove({ id: shared.id }), failsWith("FORBIDDEN"))

    const nobody = as("nobody")
    assert.deepEqual((await nobody.list()).data, [])
    assert.deepEqual((await nobody.getMany({ ids })).data, [])
    await assert.rejects(nobody.get({ id: own.id }), failsWith("NOT_FOUND"))

    // The policy names the system actor, and its row rules still apply.
    const system = app.api(shelf).asSystem("cleanup").items
    assert.equal((await system.list()).data.length, 2)
    await assert.rejects(system.remove({ id: own.id }), failsWith("FORBIDDEN"))

    assert.deepEqual((await as("mod").remove({ id: own.id })).data, {
      id: own.id,
    })
    assert.equal((await as("ann").get({ id: shared.id })).data.title, "Ours")
  } finally {
    await app.close()
  }
})

test("Fastify serves a resource's routes and OpenAPI describes them", async () => {
  const app = await startShelf({ ann: ["shelf:tags.list"] })
  const [runner] = app.modules
  const adapter = createRestAdapter(runner)
  const server = mountFastify(fastify(), adapter)
  const base = "/api/v1/shelves/items"
  async function call(
    method: "GET" | "POST" | "PATCH" | "DELETE",
    url: string,
    caller?: string,
    payload?: object
  ) {
    const response = await server.inject({
      method,
      url,
      payload,
      headers: caller ? { authorization: caller } : {},
    })
    return { ...response, status: response.statusCode, body: response.json() }
  }
  try {
    assert.equal((await call("GET", base)).status, 401)
    const created = await call("POST", base, "ann", { title: "First" })
    assert.equal(created.status, 201)
    const { id } = created.body.data
    assert.equal(created.headers.location, `${base}/${id}`)

    const read = await call("GET", `${base}/${id}`, "ann")
    assert.deepEqual(read.body.data, created.body.data)
    const many = await call("GET", `${base}/get-many?ids=${id},x`, "ann")
    assert.equal(many.body.data.length, 1)
    const listed = await call("GET", `${base}?limit=5`, "ann")
    assert.equal(listed.body.meta.pagination.hasMore, false)
    const changed = await call("PATCH", `${base}/${id}`, "ann", {
      title: "Renamed",
    })
    assert.equal(changed.body.data.title, "Renamed")
    const locked = await call("PATCH", `${base}/${id}`, "ann", { votes: 9 })
    assert.equal(locked.status, 400)
    assert.equal((await call("DELETE", `${base}/${id}`, "ben")).status, 404)
    const removed = await call("DELETE", `${base}/${id}`, "ann")
    assert.deepEqual(removed.body.data, { id })
    const unsupported = await call("POST", `${base}/${id}`, "ann", {})
    assert.equal(unsupported.status, 405)
    assert.equal(unsupported.headers.allow, "DELETE, GET, PATCH")
    assert.equal((await call("GET", `${base}/${id}/more`, "ann")).status, 404)

    const tags = "/api/v1/shelves/tags"
    assert.equal((await call("GET", tags, "ann")).status, 200)
    const denied = { title: "x", ownerId: "ann" }
    assert.equal((await call("POST", tags, "ann", denied)).status, 403)

    const document = JSON.parse(
      JSON.stringify(createOpenApiDocument([adapter]))
    )
    assert.deepEqual(Object.keys(document.paths).sort(), [
      base,
      `${base}/get-many`,
      `${base}/{id}`,
      tags,
    ])
    const item = document.paths[`${base}/{id}`]
    assert.equal(item.patch.operationId, "shelf.items.update")
    assert.deepEqual(Object.keys(item.patch.responses), [
      "200",
      "400",
      "401",
      "403",
      "404",
      "409",
      "413",
      "414",
      "415",
      "422",
      "500",
    ])
    assert.equal(item.get.responses["403"], undefined)
    const body = item.patch.requestBody.content["application/json"].schema
    assert.deepEqual(Object.keys(body.properties), ["title"])
    assert.ok(document.paths[base].post.responses["201"])
  } finally {
    await server.close()
    await app.close()
  }
})
