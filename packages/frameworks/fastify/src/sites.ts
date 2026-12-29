import { findSite, type SiteMount } from "@def9/core/adapters"
import { createPagePolicy } from "@def9/http"
import type { FastifyReply, FastifyRequest } from "fastify"

import { isFileName, readFiles, answerWithFile } from "./static-files.ts"

type Answer = (
  request: FastifyRequest,
  reply: FastifyReply,
  path: string
) => FastifyReply | undefined

/** Answers with a site's built files, and its index.html for every other page. */
function serveFiles(
  { path: base, allow }: SiteMount,
  directory: string
): Answer {
  const files = readFiles(directory)
  const index = files.get("index.html")
  if (!index) throw new Error(`${directory} has no index.html`)
  const policy = createPagePolicy(allow)

  return (request, reply, path) => {
    const name = path.slice(base.length).replace(/^\//, "")
    const found =
      files.get(name) ?? files.get(`${name.replace(/\/$/, "")}/index.html`)
    const inAssets = name.startsWith("_assets/")
    // The site's router handles every other page. A missing file isn't one, and
    // answering with one would hide that a deploy replaced it.
    if (!found && (inAssets || isFileName(name))) return undefined
    return answerWithFile(request, reply, found ?? index, {
      policy,
      // The build puts a hash in these names.
      immutable: inAssets,
    })
  }
}

/** Sends a site's pages to the dev server, whose address for it ends in a slash. */
function redirectTo({ path: base }: SiteMount, devUrl: string): Answer {
  const { origin } = new URL(devUrl)
  return (request, reply, path) => {
    const { pathname, search } = new URL(`${origin}${request.url}`)
    const slash = path === base && !pathname.endsWith("/") ? "/" : ""
    return reply.redirect(`${origin}${pathname}${slash}${search}`)
  }
}

/**
 * Prepares the modules' sites. The result answers a request that no route
 * matched, or returns undefined when it isn't for a site either. Running last
 * keeps a site at / from hiding the API or another page.
 */
export function createSites(
  sites: readonly SiteMount[],
  reserved: readonly string[]
) {
  const mounted = sites.map((site) => ({
    path: site.path,
    answer:
      "redirect" in site
        ? redirectTo(site, site.redirect)
        : serveFiles(site, site.directory),
  }))
  return (request: FastifyRequest, reply: FastifyReply) => {
    if (request.method !== "GET" && request.method !== "HEAD") return undefined
    let path: string
    try {
      path = decodeURIComponent(request.url.split("?")[0])
    } catch {
      return undefined
    }
    return findSite(mounted, path, reserved)?.answer(request, reply, path)
  }
}
