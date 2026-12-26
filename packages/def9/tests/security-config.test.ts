import assert from "node:assert/strict"
import { test } from "node:test"

import { defineConfig } from "@def9/core"

test("cors needs origins to allow, and exact ones", () => {
  const origins = ["https://app.example.com"]
  for (const security of [
    {},
    { cors: false },
    { allowedOrigins: origins },
    { allowedOrigins: origins, cors: true },
  ])
    assert.doesNotThrow(() => defineConfig({ security, modules: [] }))

  for (const security of [{ cors: true }, { allowedOrigins: [], cors: true }])
    assert.throws(
      () => defineConfig({ security, modules: [] }),
      /Name them in security\.allowedOrigins/
    )
  for (const origin of ["*", "https://*.example.com", "null"])
    assert.throws(
      () =>
        defineConfig({
          security: { allowedOrigins: [origin], cors: true },
          modules: [],
        }),
      /Expected an origin/
    )
})
