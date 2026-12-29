import assert from "node:assert/strict"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test, type TestContext } from "node:test"

import type { AdminMount, SiteMount } from "@def9/core/adapters"
import { createLogger } from "@def9/core/server"
import { fastify } from "@def9/fastify"

async function serve(
  t: TestContext,
  sites: SiteMount[],
  admin?: AdminMount,
  scalar = false
) {
  const host = fastify({ port: 0, scalar }).create({
    logger: createLogger({ write() {} }),
    admin,
    sites,
  })
  t.after(() => host.close())
  await host.mount([])
  const address = await host.start()
  return (path: string, init?: RequestInit) =>
    fetch(`${address}${path}`, { redirect: "manual", ...init })
}

async function built(t: TestContext, title: string) {
  const root = await mkdtemp(join(tmpdir(), "def9-site-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await writeFile(join(root, "secret.txt"), "secret")
  const directory = join(root, "site")
  await mkdir(join(directory, "_assets"), { recursive: true })
  await mkdir(join(directory, "about"))
  await writeFile(join(directory, "index.html"), title)
  await writeFile(join(directory, "about", "index.html"), "About")
  await writeFile(join(directory, "robots.txt"), "User-agent: *")
  await writeFile(join(directory, "_assets", "main-1a2b.js"), "start()")
  return directory
}

test("a site at / leaves the API, the admin and the docs alone", async (t) => {
  const get = await serve(
    t,
    [{ path: "/", directory: await built(t, "Home") }],
    { path: "/admin", directory: await built(t, "Admin") },
    true
  )
  const text = async (path: string) => (await get(path)).text()
  assert.equal(await text("/"), "Home")
  assert.equal(await text("/any/page"), "Home")
  assert.equal(await text("/administrator"), "Home")
  assert.equal(await text("/about"), "About")
  assert.equal(await text("/about/"), "About")
  assert.equal(await text("/admin"), "Admin")
  assert.match(await text("/api/docs/"), /Scalar|api-reference/i)
  for (const path of [
    "/api",
    "/api/unknown",
    "/%61pi/unknown",
    "/admin/assets/old.js",
    "/_assets/old.js",
    "/old.png",
  ])
    assert.equal((await get(path)).status, 404, path)
  for (const method of ["POST", "PUT", "DELETE"])
    assert.equal((await get("/", { method })).status, 404, method)
})

test("site files have the right headers", async (t) => {
  const get = await serve(t, [
    {
      path: "/",
      directory: await built(t, "Home"),
      allow: {
        connections: ["wss://live.example.com"],
        frames: ["https://video.example.com"],
      },
    },
  ])
  const page = await get("/")
  const policy = page.headers.get("content-security-policy") ?? ""
  assert.match(policy, /connect-src 'self' wss:\/\/live\.example\.com;/)
  assert.match(policy, /frame-src 'self' https:\/\/video\.example\.com;/)
  assert.match(policy, /script-src 'self';/)
  assert.doesNotMatch(policy, /unsafe/)
  assert.equal(page.headers.get("x-frame-options"), "DENY")
  assert.equal(page.headers.get("cache-control"), "no-cache")
  const etag = page.headers.get("etag") ?? ""
  const again = await get("/", { headers: { "if-none-match": etag } })
  assert.equal(again.status, 304)

  const head = await get("/", { method: "HEAD" })
  assert.equal(head.status, 200)
  assert.equal(await head.text(), "")

  const script = await get("/_assets/main-1a2b.js")
  assert.match(script.headers.get("cache-control") ?? "", /immutable/)
  const robots = await get("/robots.txt")
  assert.match(robots.headers.get("content-type") ?? "", /^text\/plain/)
})

test("no URL reaches a file outside a site's build", async (t) => {
  const get = await serve(t, [
    { path: "/", directory: await built(t, "Home") },
    { path: "/portal", directory: await built(t, "Portal") },
  ])
  for (const path of [
    "/%2e%2e/secret.txt",
    "/..%2fsecret.txt",
    "/portal/..%2fsecret.txt",
    "/_assets/..%2f..%2fsecret.txt",
    "//secret.txt",
    "/%",
  ])
    assert.doesNotMatch(await (await get(path)).text(), /^secret$/, path)
})

test("a request can't choose where a development redirect goes", async (t) => {
  const redirect = "http://localhost:39492"
  const get = await serve(t, [
    { path: "/", redirect },
    { path: "/portal", redirect },
  ])
  for (const [path, location] of [
    ["/", "/"],
    ["/a?b=c", "/a?b=c"],
    ["/portal", "/portal/"],
    ["/portal?a=b", "/portal/?a=b"],
  ])
    assert.equal(
      (await get(path)).headers.get("location"),
      redirect + location,
      path
    )
  // Runtimes differ in how many slashes they send, but not in the host.
  for (const path of ["//evil.example", "/\\evil.example"])
    assert.match(
      (await get(path)).headers.get("location") ?? "",
      /^http:\/\/localhost:39492\//,
      path
    )
  assert.equal((await get("/api/unknown")).status, 404)
})
