import assert from "node:assert/strict"
import { test } from "node:test"

import {
  defineConfig,
  defineContract,
  defineModule,
  mutation,
} from "@def9/core"
import {
  createApp,
  defineAuthProvider,
  defineHandlers,
} from "@def9/core/server"
import { z } from "zod"

const operation = { input: z.object({}), output: z.object({}) }

test("only an operation with a signed-in caller can be idempotent", () => {
  assert.equal(mutation({ ...operation, idempotent: true }).idempotent, true)
  assert.throws(
    () => mutation({ ...operation, idempotent: true, auth: "public" }),
    /A public operation can't be idempotent/
  )
  // @ts-expect-error Leave it out instead.
  assert.throws(() => mutation({ ...operation, idempotent: false }))
})

test("says what's missing when there is nowhere to keep the answers", async () => {
  const orders = defineModule({
    id: "orders",
    contract: defineContract({
      operations: { place: mutation({ ...operation, idempotent: true }) },
    }),
    authProvider: async (): Promise<{ default: unknown }> => ({
      default: defineAuthProvider(orders, () => ({
        resolve: () => null,
        hasPermission: () => false,
      })),
    }),
  })
  const app = createApp(
    defineConfig({ modules: [orders] }),
    defineHandlers(orders, { place: () => ({}) })
  )
  await assert.rejects(
    app.start(),
    /Module orders has idempotent operations, which keep their answers in a migration-capable database/
  )
  await app.close()
})

test("the config checks how long answers are kept", () => {
  for (const keepFor of ["1 day", "0h", ""]) {
    assert.throws(
      // @ts-expect-error A duration has a number and a unit.
      () => defineConfig({ modules: [], idempotency: { keepFor } }),
      /Expected a duration/
    )
  }
})
