import assert from "node:assert/strict"
import { test } from "node:test"

import { defineConfig, defineContract, defineModule } from "@def9/core"
import { defineSite, findSite, type SiteMount } from "@def9/core/adapters"
import { createApp, defineAdminApp } from "@def9/core/server"

const contract = defineContract({ operations: {} })

const withSite = (id: string, path: string) =>
  defineModule({
    id,
    contract,
    site: async (): Promise<unknown> => ({
      default: defineSite({
        path,
        root: "./web",
        build: async () => {},
        develop: async () => ({ handle() {}, close: async () => {} }),
      }),
    }),
  })

/** Starts an app and returns the sites its host got, with what it logged. */
async function start(
  modules: Parameters<typeof defineConfig>[0]["modules"],
  onDemand?: true
) {
  let sites: readonly SiteMount[] | undefined
  const logs: string[] = []
  const app = createApp(
    defineConfig({
      modules,
      logger: { write: ({ message }) => void logs.push(message) },
      framework: {
        onDemand,
        create(context) {
          sites = context?.sites
          return { mount() {}, start: () => "http://test", close() {} }
        },
      },
    })
  )
  try {
    await app.start()
  } finally {
    await app.close()
  }
  return { sites, logs: logs.join("\n") }
}

test("a site that isn't built is left out with a warning", async () => {
  const { sites, logs } = await start([withSite("shop", "/")()])
  assert.deepEqual(sites, [])
  assert.match(logs, /site of module shop isn't built, so \/ answers 404/)
})

test("two sites can't share a path, or take the admin's", async () => {
  await assert.rejects(
    start([withSite("shop", "/")(), withSite("blog", "/")()]),
    /Modules shop and blog both have a site at \//
  )
  const admin = defineModule({
    id: "admin",
    contract,
    adminApp: async (): Promise<unknown> => ({
      default: defineAdminApp(admin, {
        path: () => "/admin",
        build: async () => {},
        develop: async () => ({ url: "", close: async () => {} }),
      }),
    }),
  })
  await assert.rejects(
    start([withSite("shop", "/admin/shop")(), admin()]),
    /at \/admin\/shop, which belongs to the admin/
  )
})

test("a host that another framework runs gets no sites", async () => {
  const { sites, logs } = await start([withSite("shop", "/")()], true)
  assert.equal(sites, undefined)
  assert.doesNotMatch(logs, /isn't built/)
})

test("a URL belongs to the site with the longest path", () => {
  const sites = [{ path: "/" }, { path: "/shop/eu" }, { path: "/shop" }]
  const find = (path: string) => findSite(sites, path, ["/admin"])?.path
  assert.equal(find("/"), "/")
  assert.equal(find("/shopping"), "/")
  assert.equal(find("/shop/cart"), "/shop")
  assert.equal(find("/shop/eu/cart"), "/shop/eu")
  assert.equal(find("/apis"), "/")
  for (const path of ["/api", "/api/v1/x", "/admin", "/admin/x"])
    assert.equal(find(path), undefined, path)
})
