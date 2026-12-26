import { request } from "node:http"
import type { TestContext } from "node:test"

import {
  defineConfig,
  defineContract,
  defineLogger,
  defineModule,
  mutation,
  query,
} from "@def9/core"
import type { FrameworkProvider } from "@def9/core/adapters"
import { createApp, defineHandlers } from "@def9/core/server"
import { z } from "zod"

const io = {
  auth: "public",
  input: z.object({}),
  output: z.object({ ok: z.boolean() }),
} as const
const notes = defineModule({
  id: "notes",
  contract: defineContract({
    operations: {
      read: query({ ...io, path: "/" }),
      save: mutation({ ...io, path: "/save" }),
    },
  }),
})
const handler = () => ({ ok: true })

type SendOptions = {
  method?: string
  headers?: Record<string, string>
  body?: string
}

/** Starts an app with one read and one write, and returns how to send to it. */
export async function startNotes(
  t: TestContext,
  framework: FrameworkProvider,
  security?: { allowedOrigins?: string[]; cors?: boolean }
) {
  const app = createApp(
    defineConfig({
      framework,
      logger: defineLogger({ write() {} }),
      security,
      modules: [notes],
    }),
    defineHandlers(notes, { read: handler, save: handler })
  )
  t.after(() => app.close())
  const address = new URL((await app.start()) ?? "")

  /** Node's fetch won't send a chosen Host or an unescaped path. */
  return (
    path: string,
    { method = "GET", headers = {}, body }: SendOptions = {}
  ) =>
    new Promise<{
      status?: number
      headers: Record<string, string | string[] | undefined>
      text: string
    }>((resolve, reject) => {
      const sent = request(
        { host: address.hostname, port: address.port, path, method, headers },
        async (response) => {
          let text = ""
          for await (const chunk of response) text += chunk
          resolve({
            status: response.statusCode,
            headers: response.headers,
            text,
          })
        }
      )
      sent.on("error", reject)
      sent.end(body)
    })
}
