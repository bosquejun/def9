import type { IncomingMessage, Server, ServerResponse } from "node:http"

import { z } from "zod"

import { defineEnv } from "./env.ts"

/** Variables the core reads about the modules' sites. */
export const siteEnv = defineEnv({
  DEF9_SITE_DEV_URL: z
    .url({ protocol: /^https?$/ })
    .optional()
    .describe(
      "Where def9 develop serves the modules' sites. It sets this itself, so the app can send their pages there."
    ),
})

const callback = <Callback extends (...input: never[]) => unknown>() =>
  z.custom<Callback>(
    (value) => typeof value === "function",
    "Expected a function"
  )

// These end up in a security policy, where a space or semicolon starts a new
// rule, so only a plain origin gets through.
const host =
  "(?:\\*\\.)?[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+(?::\\d+)?"
const origins = (scheme: string, expected: string) =>
  z.array(z.string().regex(new RegExp(`^${scheme}://${host}$`), expected))
const httpsOrigins = origins(
  "https",
  "Expected an origin such as https://cdn.example.com, in lowercase and without a path"
)

export const siteAllowSchema = z
  .strictObject({
    scripts: httpsOrigins
      .optional()
      .describe(
        "Where scripts may load from. They can do anything a page can."
      ),
    styles: httpsOrigins.optional().describe("Where styles may load from."),
    fonts: httpsOrigins.optional().describe("Where fonts may load from."),
    images: httpsOrigins.optional().describe("Where images may load from."),
    media: httpsOrigins
      .optional()
      .describe("Where audio and video may load from."),
    connections: origins(
      "(?:https|wss)",
      "Expected an origin such as https://api.example.com or wss://live.example.com, in lowercase and without a path"
    )
      .optional()
      .describe("What the page may call, such as with fetch()."),
    frames: httpsOrigins
      .optional()
      .describe("Whose pages may show in a frame on the site."),
  })
  .describe(
    "Other origins the site's pages may use. Without this, browsers only let them use the app itself."
  )

export type SiteAllow = z.infer<typeof siteAllowSchema>

export type SiteBuildContext = {
  /** Where the site is served, such as / or /portal. */
  path: string
  /** The folder with the site's own source files. */
  root: string
  /** A folder for generated files, inside the app. */
  workDir: string
  /** Where the browser files go, with an index.html. */
  outDir: string
}

export type SiteDevelopContext = Omit<SiteBuildContext, "outDir"> & {
  /** The server that all sites share, to add a WebSocket to for hot reload. */
  server: Server
}

export type SiteDevelopment = {
  /** Answers a request for something at the site's path. */
  handle(request: IncomingMessage, response: ServerResponse): void
  close(): Promise<void>
}

export const sitePathSchema = z
  .string()
  .regex(
    /^(?:\/|(?:\/[A-Za-z0-9_-]+)+)$/,
    "Expected / or an absolute path with static segments, such as /portal"
  )
  .refine(
    (path) => !isUnder(path, "/api"),
    "A site can't be under /api, which serves the modules"
  )

export const siteSchema = z
  .strictObject({
    path: sitePathSchema.describe("Where the app serves the site."),
    root: z
      .string()
      .min(1)
      .describe(
        "The folder with the site's source files, relative to the file that defines it."
      ),
    allow: siteAllowSchema.optional(),
    build: callback<(context: SiteBuildContext) => Promise<void>>().describe(
      "Writes the browser files to outDir. The host caches files in _assets for good, so their names must change with their contents."
    ),
    develop: callback<
      (context: SiteDevelopContext) => Promise<SiteDevelopment>
    >().describe("Serves the source files with hot reload."),
  })
  .describe("A module's own browser app, which the host serves.")

export type Site = z.infer<typeof siteSchema>

/**
 * Declares a module's site, for a package that brings a bundler. Import the
 * bundler inside `build` and `develop`, because a running app needs neither.
 */
export function defineSite(site: z.input<typeof siteSchema>): Readonly<Site> {
  return Object.freeze(siteSchema.parse(site))
}

/** A site's path, with its built files or the dev server that has them. */
export type SiteMount = { path: string; allow?: SiteAllow } & (
  { directory: string } | { redirect: string }
)

/** Whether a URL's path is at or below another. */
export function isUnder(path: string, parent: string) {
  return parent === "/" || path === parent || path.startsWith(`${parent}/`)
}

/**
 * Finds the site a URL's path belongs to, which is the one with the longest
 * path. `/api` and the `reserved` paths, such as the admin's, belong to none,
 * so a wrong API address never answers with a page.
 */
export function findSite<Entry extends { path: string }>(
  sites: readonly Entry[],
  path: string,
  reserved: readonly string[] = []
): Entry | undefined {
  if (["/api", ...reserved].some((parent) => isUnder(path, parent))) {
    return undefined
  }
  return sites
    .filter((site) => isUnder(path, site.path))
    .sort((a, b) => b.path.length - a.path.length)[0]
}
