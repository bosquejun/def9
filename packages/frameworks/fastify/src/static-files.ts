import { createHash } from "node:crypto"
import { readdirSync, readFileSync } from "node:fs"
import { extname, join, relative, sep } from "node:path"

import type { FastifyReply, FastifyRequest } from "fastify"

const types: Record<string, string> = {
  ".avif": "image/avif",
  ".css": "text/css; charset=utf-8",
  ".gif": "image/gif",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".mp3": "audio/mpeg",
  ".mp4": "video/mp4",
  ".pdf": "application/pdf",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".wasm": "application/wasm",
  ".webm": "video/webm",
  ".webp": "image/webp",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".xml": "application/xml; charset=utf-8",
}

/** Whether a name ends like a file's, such as logo.png, rather than a page's. */
export const isFileName = (name: string) => extname(name) in types

/**
 * Reads every file once at startup. A request only ever picks one of these by
 * name, so no URL can reach another file on disk.
 */
export function readFiles(directory: string) {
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

export type StaticFile = NonNullable<
  ReturnType<ReturnType<typeof readFiles>["get"]>
>

/** Sends a file, or says that the browser's copy is still right. */
export function answerWithFile(
  request: FastifyRequest,
  reply: FastifyReply,
  file: StaticFile,
  { policy, immutable }: { policy: string; immutable: boolean }
) {
  reply.headers({
    "content-security-policy": policy,
    "content-type": file.type,
    etag: file.etag,
    "cache-control": immutable
      ? "public, max-age=31536000, immutable"
      : "no-cache",
  })
  if (request.headers["if-none-match"] === file.etag) {
    return reply.code(304).send()
  }
  // The URL only picks a file read at startup and is never in the body.
  // nosemgrep: javascript.express.security.audit.xss.direct-response-write.direct-response-write
  return reply.send(file.body)
}
