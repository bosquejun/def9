import assert from "node:assert/strict"
import { test } from "node:test"
import {
  definePermissions,
  defineConfig,
  defineModule,
  defineContract,
  successOutput,
} from "@def9/core"
import type { FrameworkProvider } from "@def9/core/adapters"
import {
  createApp,
  defineAuthProvider,
  defineHandlers,
} from "@def9/core/server"
import { upload, download } from "@def9/http/routes"
import { z } from "zod"

const permissions = definePermissions({
  store: { description: "Store a private file." },
})
const files = defineModule({
  id: "files",
  authProvider: async (): Promise<{ default: unknown }> => ({
    default: defineAuthProvider(files, () => ({
      resolve: ({ authorization }) =>
        authorization ? { id: authorization } : null,
      hasPermission: (user) => user.id === "writer",
    })),
  }),
  contract: defineContract({
    permissions,
    operations: {
      save: upload({
        auth: "public",
        method: "PUT",
        path: "/{id}",
        description: "Save a file.",
        maxBytes: 2 * 1024 * 1024,
        output: z.object({ size: z.number() }),
      }),
      small: upload({
        auth: "public",
        description: "Accept three bytes.",
        maxBytes: 3,
        output: successOutput,
      }),
      limited: upload({
        auth: "public",
        description: "Accept one file.",
        rateLimit: { max: 1, window: "1m", by: "ip" },
        output: successOutput,
      }),
      privateFile: upload({
        auth: permissions.store,
        description: "Save a private file.",
        output: successOutput,
      }),
      read: download({
        auth: "public",
        path: "/{id}",
        description: "Read a file.",
      }),
    },
  }),
})

export function fileApp(framework?: FrameworkProvider) {
  const prefix = new Uint8Array(4)
  let size = 0
  return createApp(
    defineConfig({ modules: [files], framework }),
    defineHandlers(files, {
      async save({ input: { request, id } }) {
        assert.equal(id, "item")
        assert.equal(
          request.headers.get("content-type"),
          "application/octet-stream"
        )
        assert.ok(request.body)
        size = 0
        // Keep only the four bytes needed to test the range response.
        for await (const chunk of request.body) {
          if (size < prefix.length)
            prefix.set(chunk.subarray(0, prefix.length - size), size)
          size += chunk.byteLength
        }
        return { size }
      },
      small() {
        throw new Error(
          "The declared size should be checked before the handler runs"
        )
      },
      async limited({ input: { request } }) {
        await request.arrayBuffer()
        return { success: true }
      },
      privateFile({ authUser }) {
        assert.equal(authUser.id, "writer")
        return { success: true }
      },
      read({ input: { id, request } }) {
        assert.equal(id, "item")
        assert.equal(request.headers.get("range"), "bytes=1-3")
        return {
          response: new Response(
            new ReadableStream({
              start(controller) {
                controller.enqueue(prefix.slice(1, 2))
                controller.enqueue(prefix.slice(2, 4))
                controller.close()
              },
            }),
            {
              status: 206,
              headers: {
                "content-type": "application/octet-stream",
                "cache-control": "private, max-age=60",
                "content-range": `bytes 1-3/${size}`,
              },
            }
          ),
        }
      },
    })
  )
}

export function testTransfers(
  name: string,
  framework: () => FrameworkProvider
) {
  test(
    name + " streams binary files and preserves range responses",
    async (t) => {
      const host = fileApp(framework())
      t.after(() => host.close())
      const url = (await host.start()) + "/api/v1/files"
      const body = new Uint8Array(1024 * 1024 + 1)
      body.set([0, 255, 128, 0])
      const put = await fetch(url + "/item", {
        method: "PUT",
        body,
        headers: { "content-type": "application/octet-stream" },
      })
      assert.equal(put.status, 200)
      assert.deepEqual(JSON.parse(await put.text()).data, { size: body.length })
      const read = await fetch(url + "/item", {
        headers: { range: "bytes=1-3" },
      })
      assert.equal(read.status, 206)
      assert.equal(read.headers.get("cache-control"), "private, max-age=60")
      assert.equal(
        read.headers.get("content-range"),
        "bytes 1-3/" + body.length
      )
      assert.equal(read.headers.get("x-content-type-options"), "nosniff")
      assert.deepEqual(
        new Uint8Array(await read.arrayBuffer()),
        body.slice(1, 4)
      )
      const post = (path: string, init: RequestInit) =>
        fetch(url + path, { method: "POST", ...init })
      assert.equal((await post("/private-file", { body: "hi" })).status, 401)
      assert.equal(
        (await post("/private-file", { headers: { authorization: "reader" } }))
          .status,
        403
      )
      assert.equal(
        (await post("/private-file", { headers: { authorization: "writer" } }))
          .status,
        200
      )
      assert.equal(
        (
          await post("/limited", {
            body: "hi",
            headers: { origin: "https://other.example" },
          })
        ).status,
        403
      )
      assert.equal((await post("/limited", { body: "hi" })).status, 200)
      assert.equal((await post("/limited", { body: "hi" })).status, 429)
    }
  )
  for (const chunked of [true, false]) {
    test(
      name +
        (chunked
          ? " enforces the default limit while reading"
          : " checks the declared size before dispatch"),
      async (t) => {
        const host = fileApp(framework())
        t.after(() => host.close())
        const url =
          (await host.start()) +
          "/api/v1/files/" +
          (chunked ? "limited" : "small")
        const data = new Uint8Array(1024 * 1024 + 1)
        const response = await fetch(url, {
          method: "POST",
          duplex: "half",
          body: chunked ? new Blob([data]).stream() : data.slice(0, 4),
        } as RequestInit)
        assert.equal(response.status, 413)
        assert.equal(
          JSON.parse(await response.text()).error.code,
          "PAYLOAD_TOO_LARGE"
        )
      }
    )
  }
}
