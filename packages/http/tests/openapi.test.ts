import assert from "node:assert/strict"
import { test } from "node:test"

import { createOpenApiDocument, createRestAdapter } from "@def9/http"
import {
  combineContracts,
  defineContract,
  defineEntity,
  defineModule,
  query,
  resource,
} from "def9"
import { createModuleRunner, defineHandlers, defineModel } from "def9/server"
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
