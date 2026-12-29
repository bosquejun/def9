import { createHash } from "node:crypto"
import { readdirSync, readFileSync } from "node:fs"
import { extname, join, relative, sep } from "node:path"

import type { AdminMount } from "@def9/core/adapters"
import { pageHeaders } from "@def9/http"
import type { FastifyInstance } from "fastify"

const types: Record<string, string> = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".jpg": "image/jpeg",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
}

/**
 * Reads every file once at startup. A request only ever picks one of these by
 * name, so no URL can reach another file on disk.
 */
function readFiles(directory: string) {
  return new Map(
    readdirSync(directory, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => {
        const file = join(entry.parentPath, entry.name)
        const body = readFileSync(file)
        const name = relative(directory, file).split(sep).join("/")
        const etag = `"${createHash("sha256").update(body).digest("base64url")}"`
        const type = types[extname(name)] ?? "application/octet-stream"
        return [name, { body, etag, type }] as const
      })
  )
}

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
      const file = found ?? index
      reply.headers({
        ...pageHeaders,
        "content-type": file.type,
        etag: file.etag,
        // Names under assets/ contain a hash of the file.
        "cache-control": name.startsWith("assets/")
          ? "public, max-age=31536000, immutable"
          : "no-cache",
      })
      if (request.headers["if-none-match"] === file.etag) {
        return reply.code(304).send()
      }
      // The URL only picks a file read at startup and is never in the body.
      // nosemgrep: javascript.express.security.audit.xss.direct-response-write.direct-response-write
      return reply.send(file.body)
    })
  }
}
