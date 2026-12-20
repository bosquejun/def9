import assert from "node:assert/strict"
import { test } from "node:test"
import { gzipSync } from "node:zlib"

import { build } from "vite"

const entry = "virtual:entry"
const source = `
  import { contract as feedback } from "@def9/feedback/contract"
  import { contract as auth } from "@def9/auth/contract"
  import { createSessionOptions } from "@def9/auth/client"
  import { createClient } from "@def9/client"
  import { createQueryOptions } from "@def9/client/query"
  const q = createQueryOptions(createClient({ modules: { auth, feedback } }))
  console.log(createSessionOptions(q.auth))
`

test("the client and a contract bundle for a browser without server code", async () => {
  const bundled: string[] = []
  let size = 0
  await build({
    configFile: false,
    logLevel: "silent",
    root: import.meta.dirname,
    build: { write: false, rollupOptions: { input: entry } },
    plugins: [
      {
        name: "entry",
        resolveId: (id) =>
          id === entry ? `${import.meta.dirname}/entry.js` : null,
        load: (id) => (id.endsWith("/tests/entry.js") ? source : null),
        generateBundle(_options, bundle) {
          for (const chunk of Object.values(bundle)) {
            if (chunk.type !== "chunk") continue
            size += gzipSync(chunk.code).length
            for (const [id, { renderedLength }] of Object.entries(
              chunk.modules
            )) {
              if (renderedLength > 0) bundled.push(id)
            }
          }
        },
      },
    ],
  })
  assert.ok(bundled.some((id) => id.includes("/client/dist/")))
  const server =
    /kysely|sqlite|\/dist\/admin\/|@tanstack|fastify|\/dist\/server\/|browser-external|node:/
  assert.deepEqual(
    bundled.filter((id) => server.test(id)),
    []
  )
  assert.ok(size < 50_000, `The bundle is ${size} bytes compressed`)
})
