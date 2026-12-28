import type { FrameworkContext } from "@def9/core/adapters"
import type { FastifyInstance } from "fastify"
import { contentSecurityPolicy } from "./admin.ts"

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
          "content-security-policy": contentSecurityPolicy,
          "cache-control": "no-store",
          "referrer-policy": "no-referrer",
          "content-type": type,
        })
        .send(bytes)
    )
  }
}
