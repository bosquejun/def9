import assert from "node:assert/strict"
import { test } from "node:test"

import { defineModule } from "@def9/core"
import {
  createModuleRunner,
  defineHandlers,
  defineService,
} from "@def9/core/server"
import { ZodError } from "zod"

import { feedback } from "./support/feedback.ts"

test("use caches services at their declared lifetimes and resolves service dependencies", async () => {
  let moduleSetups = 0
  let contextSetups = 0
  const shared = defineService(feedback, {
    lifetime: "module",
    setup: () => ({ generation: ++moduleSetups }),
  })
  const current = defineService(feedback, {
    setup: ({ use }) => ({ shared: use(shared), generation: ++contextSetups }),
  })
  const serviceRunner = createModuleRunner(
    feedback,
    defineHandlers(feedback, {
      getTop: ({ use }) => {
        const service = use(current)
        assert.equal(use(current), service)
        return [{ title: `${service.shared.generation}:${service.generation}` }]
      },
    })
  )

  assert.deepEqual(await serviceRunner.invoke("getTop", {}), {
    kind: "success",
    data: [{ title: "1:1" }],
  })
  assert.deepEqual(await serviceRunner.invoke("getTop", {}), {
    kind: "success",
    data: [{ title: "1:2" }],
  })
})

test("use rejects cross-module, shorter-lived, and circular service dependencies", async () => {
  const other = defineModule({ ...feedback, id: "other" })
  const foreign = defineService(other, { setup: () => ({}) })
  const current = defineService(feedback, { setup: () => ({}) })
  const wrongLifetime = defineService(feedback, {
    lifetime: "module",
    // @ts-expect-error A module service cannot depend on a context service.
    setup: ({ use }) => use(current),
  })
  const cycle = defineService(feedback, {
    setup: ({ use }): Record<string, never> => use(cycle),
  })

  for (const [service, expected] of [
    [foreign, /only use its own services/],
    [wrongLifetime, /cannot use a context service/],
    [cycle, /Circular service dependency/],
  ] as const) {
    const serviceRunner = createModuleRunner(
      feedback,
      defineHandlers(feedback, {
        getTop: ({ use }) => {
          // @ts-expect-error One case uses a service from a different module.
          use(service)
          return []
        },
      })
    )
    await assert.rejects(serviceRunner.invoke("getTop", {}), expected)
  }

  // @ts-expect-error A service factory must be callable.
  assert.throws(() => defineService(feedback, { setup: {} }), ZodError)
})
