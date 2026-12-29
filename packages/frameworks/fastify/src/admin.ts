import type { AdminMount } from "@def9/core/adapters"
import { createPagePolicy } from "@def9/http"
import type { FastifyInstance } from "fastify"

import { readFiles, answerWithFile } from "./static-files.ts"

export const contentSecurityPolicy = createPagePolicy()

/** Serves the built admin, or sends its requests to the dev server. */
export function mountAdmin(app: FastifyInstance, admin: AdminMount) {
  const { path } = admin
  if ("redirect" in admin) {
    const { origin } = new URL(admin.redirect)
    // The dev server's own address for the admin ends in a slash.
    app.get(path, (request, reply) => {
      const { search } = new URL(request.url, origin)
      return reply.redirect(`${origin}${path}/${search}`)
    })
    app.get(`${path}/*`, (request, reply) =>
      reply.redirect(`${origin}${request.url}`)
    )
    return
  }

  const files = readFiles(admin.directory)
  const index = files.get("index.html")
  if (!index) throw new Error(`${admin.directory} has no index.html`)

  for (const url of [path, `${path}/*`]) {
    app.get(url, (request, reply) => {
      const { "*": name = "" } = request.params as { "*"?: string }
      const found = files.get(name)
      // The admin's router handles every other path. A missing asset isn't a
      // page, and answering with one would hide that a deploy replaced it.
      if (!found && name.startsWith("assets/")) return reply.callNotFound()
      return answerWithFile(request, reply, found ?? index, {
        policy: contentSecurityPolicy,
        // Names under assets/ contain a hash of the file.
        immutable: name.startsWith("assets/"),
      })
    })
  }
}
