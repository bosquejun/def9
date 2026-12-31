import type { FrameworkContext } from "@def9/core/adapters"
import { pageHeaders } from "@def9/http"
import type { FastifyInstance } from "fastify"

/** Register only the files declared at startup. No path ever reads from disk. */
export function mountPublicFiles(
  app: FastifyInstance,
  publicFiles: NonNullable<FrameworkContext["publicFiles"]>
) {
  for (const { path, type, body } of publicFiles) {
    const bytes = Buffer.from(body)
    app.get(path, async (_request, reply) =>
      reply
        .headers({
          ...pageHeaders,
          "cache-control": "no-store",
          "content-type": type,
        })
        .send(bytes)
    )
  }
}
