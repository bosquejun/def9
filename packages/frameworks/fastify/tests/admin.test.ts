import assert from "node:assert/strict"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test, type TestContext } from "node:test"

import type { AdminMount } from "@def9/core/adapters"
import { createLogger } from "@def9/core/server"
import { fastify } from "@def9/fastify"

async function serve(t: TestContext, admin: AdminMount) {
  const host = fastify({ port: 0 }).create({
    logger: createLogger({ write() {} }),
    admin,
  })
  t.after(() => host.close())
  await host.mount([])
  const address = await host.start()
  return (path: string, init?: RequestInit) =>
    fetch(`${address}${path}`, { redirect: "manual", ...init })
}

async function builtAdmin(t: TestContext) {
  const root = await mkdtemp(join(tmpdir(), "def9-admin-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const directory = join(root, "admin-app")
  await mkdir(join(directory, "assets"), { recursive: true })
  await writeFile(join(root, "secret.txt"), "secret")
  await writeFile(join(directory, "index.html"), "<title>Admin</title>")
  await writeFile(join(directory, "manifest.webmanifest"), '{"name":"Admin"}')
  await writeFile(join(directory, "assets", "main-1a2b.js"), "start()")
  return directory
}

test("every admin page answers with the app, under a strict policy", async (t) => {
  const get = await serve(t, { path: "/admin", directory: await builtAdmin(t) })
  for (const path of ["/admin", "/admin/", "/admin/feedback/fbi_1?tab=a"]) {
    const response = await get(path)
    assert.equal(response.status, 200, path)
    assert.equal(await response.text(), "<title>Admin</title>")
    assert.equal(response.headers.get("cache-control"), "no-cache")
    assert.equal(response.headers.get("x-frame-options"), "DENY")
    const policy = response.headers.get("content-security-policy") ?? ""
    assert.match(policy, /script-src 'self';/)
    assert.match(policy, /manifest-src 'self';/)
    assert.doesNotMatch(policy, /unsafe/)
  }
  // Other paths are still the API's.
  assert.equal((await get("/administrator")).status, 404)
  assert.equal((await get("/admin", { method: "POST" })).status, 404)
})

test("serves the admin's web manifest with its media type", async (t) => {
  const get = await serve(t, {
    path: "/manage",
    directory: await builtAdmin(t),
  })
  const manifest = await get("/manage/manifest.webmanifest")
  assert.equal(manifest.status, 200)
  assert.match(
    manifest.headers.get("content-type") ?? "",
    /^application\/manifest\+json/
  )
  assert.deepEqual(await manifest.json(), { name: "Admin" })
})

test("hashed files are cached for good, and a missing one is a 404", async (t) => {
  const get = await serve(t, { path: "/admin", directory: await builtAdmin(t) })
  const script = await get("/admin/assets/main-1a2b.js")
  assert.equal(await script.text(), "start()")
  assert.match(script.headers.get("content-type") ?? "", /^text\/javascript/)
  assert.match(script.headers.get("cache-control") ?? "", /immutable/)
  assert.equal((await get("/admin/assets/main-old.js")).status, 404)

  const etag = (await get("/admin")).headers.get("etag") ?? ""
  const again = await get("/admin", { headers: { "if-none-match": etag } })
  assert.equal(again.status, 304)
})

test("no URL reaches a file outside the build", async (t) => {
  const get = await serve(t, { path: "/admin", directory: await builtAdmin(t) })
  for (const path of [
    "/admin/%2e%2e/secret.txt",
    "/admin/..%2fsecret.txt",
    "/admin/assets/..%2f..%2fsecret.txt",
    "/admin//secret.txt",
  ]) {
    assert.doesNotMatch(await (await get(path)).text(), /^secret$/, path)
  }
})

test("in development the host sends the admin to the dev server", async (t) => {
  for (const path of ["/admin", "/ops/manage"]) {
    const get = await serve(t, { path, redirect: "http://localhost:39491" })
    // The dev server's address for the admin ends in a slash, and it has no
    // page at the same one without.
    for (const [from, to] of [
      ["", "/"],
      ["?tab=a&next=/b?c", "/?tab=a&next=/b?c"],
      ["/", "/"],
      ["/?tab=a", "/?tab=a"],
      ["/feedback?tab=a", "/feedback?tab=a"],
    ]) {
      const response = await get(path + from)
      assert.equal(response.status, 302, path + from)
      assert.equal(
        response.headers.get("location"),
        `http://localhost:39491${path}${to}`
      )
    }
    assert.equal((await get(`${path}istrator`)).status, 404)
  }
})

test("a request can't choose where the development redirect goes", async (t) => {
  const get = await serve(t, {
    path: "/admin",
    redirect: "http://localhost:39491",
  })
  for (const path of [
    "/admin//evil.example",
    "/admin?//evil.example",
    "/%61dmin?next=http://evil.example",
  ]) {
    assert.match(
      (await get(path)).headers.get("location") ?? "",
      /^http:\/\/localhost:39491\/admin\//,
      path
    )
  }
})
