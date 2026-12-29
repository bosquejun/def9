import type { SiteAllow } from "@def9/core/adapters"

/**
 * The content policy for pages the app serves itself. They get the app's own
 * files and API, so injected markup can't load or send anything, plus the
 * origins a site allows.
 */
export function createPagePolicy(allow: SiteAllow = {}) {
  const rule = (name: string, own: string, origins: string[] = []) =>
    [name, own, ...origins].join(" ")
  return [
    "default-src 'none'",
    rule("script-src", "'self'", allow.scripts),
    rule("style-src", "'self'", allow.styles),
    rule("font-src", "'self'", allow.fonts),
    rule("img-src", "'self' data:", allow.images),
    rule("media-src", "'self'", allow.media),
    "manifest-src 'self'",
    rule("connect-src", "'self'", allow.connections),
    ...(allow.frames?.length
      ? [rule("frame-src", "'self'", allow.frames)]
      : []),
    "form-action 'self'",
    "base-uri 'none'",
    "frame-ancestors 'none'",
  ].join("; ")
}
