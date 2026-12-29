import assert from "node:assert/strict"
import { test } from "node:test"

import {
  combineContracts,
  defineConfig,
  defineContract,
  defineEntity,
  defineModule,
  definePermissions,
  query,
  resource,
} from "@def9/core"
import {
  createApp,
  createModuleRunner,
  defineAuthProvider,
  defineHandlers,
  defineModel,
} from "@def9/core/server"
import { createOpenApiDocument, createRestAdapter } from "@def9/http"
import { z } from "zod"

test("OpenAPI groups a combined contract's operations by feature", () => {
  const Item = defineEntity({ schema: { title: z.string() } })
  const ping = query({
    auth: "public",
    input: z.object({}),
    output: z.object({ ok: z.boolean() }),
  })
  const shop = defineModule({
    id: "shop",
    contract: combineContracts({
      entity: Item,
      contracts: {
        stock: defineContract({
          operations: {
            items: resource(Item, {
              auth: "public",
              operations: ["list", "get"],
            }),
          },
        }),
        giftCards: defineContract({ operations: { redeem: ping } }),
      },
    }),
  })
  const items = defineModel(shop)
  const status = defineModule({
    id: "status",
    contract: defineContract({ operations: { ping } }),
  })
  const document = createOpenApiDocument([
    createRestAdapter(
      createModuleRunner(
        shop,
        defineHandlers(shop, {
          items: { model: items },
          redeem: () => ({ ok: true }),
        })
      )
    ),
    createRestAdapter(
      createModuleRunner(
        status,
        defineHandlers(status, { ping: () => ({ ok: true }) })
      )
    ),
  ])
  assert.equal(document.openapi, "3.2.0")
  assert.deepEqual(document.tags, [
    { name: "Shop" },
    { name: "Shop: Stock", "x-displayName": "Stock", parent: "Shop" },
    { name: "Status" },
  ])
  const tagsOf = (path: string) => Reflect.get(document.paths[path].get, "tags")
  assert.deepEqual(tagsOf("/api/v1/shops/items"), ["Shop: Stock"])
  assert.deepEqual(tagsOf("/api/v1/shops/redeem"), ["Shop"])
  assert.deepEqual(tagsOf("/api/v1/statuses/ping"), ["Status"])
})

test("OpenAPI says which permissions an app can open to visitors", async () => {
  const permissions = definePermissions({
    read: { description: "Read", visitors: true },
    write: { description: "Write" },
  })
  const operation = { input: z.object({}), output: z.object({}) }
  const wall = defineModule({
    id: "wall",
    contract: defineContract({
      permissions,
      operations: {
        read: query({ ...operation, auth: permissions.read }),
        write: query({ ...operation, auth: permissions.write }),
      },
    }),
    authProvider: async (): Promise<{ default: unknown }> => ({
      default: defineAuthProvider(wall, () => ({
        resolve: () => null,
        hasPermission: () => false,
      })),
    }),
  })
  const app = createApp(
    defineConfig({ modules: [wall] }),
    defineHandlers(wall, { read: () => ({}), write: () => ({}) })
  )
  await app.start()
  const { paths } = createOpenApiDocument(
    app.modules.map((runner) => createRestAdapter(runner))
  )
  await app.close()
  const badgesOf = (path: string) => Reflect.get(paths[path].get, "x-badges")
  assert.deepEqual(badgesOf("/api/v1/walls/read"), [
    { name: "wall:read" },
    { name: "Can be open to visitors" },
  ])
  assert.deepEqual(badgesOf("/api/v1/walls/write"), [{ name: "wall:write" }])
})

test("OpenAPI titles use the singular of a resource's name", () => {
  const Item = defineEntity({ schema: { title: z.string() } })
  const item = resource(Item, { auth: "public", operations: ["get"] })
  const titles = {
    categories: "Get Category",
    movies: "Get Movie",
    boxes: "Get Box",
    statuses: "Get Status",
    releases: "Get Release",
    series: "Get Series",
    feedback: "Get Feedback",
    giftCards: "Get Gift Card",
  }
  const library = defineModule({
    id: "library",
    contract: defineContract({
      entity: Item,
      operations: Object.fromEntries(
        Object.keys(titles).map((name) => [name, item])
      ),
    }),
  })
  const model = defineModel(library)
  const { paths } = createOpenApiDocument([
    createRestAdapter(
      createModuleRunner(
        library,
        defineHandlers(
          library,
          Object.fromEntries(
            Object.keys(titles).map((name) => [name, { model }])
          )
        )
      )
    ),
  ])
  assert.deepEqual(
    Object.values(paths).map(({ get }) => Reflect.get(get, "summary")),
    Object.values(titles)
  )
})
