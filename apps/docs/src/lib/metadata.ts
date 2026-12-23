import type { Metadata } from "next"

import { appName } from "./shared.ts"

/**
 * A page's title in search results, which has to say it's about Def9. One that
 * does already keeps the room a second mention would take.
 */
export const searchTitle = (title: string) =>
  title.includes(appName) ? title : `${title} | ${appName}`

/** How many characters of a title search results show, roughly. */
export const searchTitleLimit = 60

/**
 * A page's own title, description and address, for search engines and link
 * previews. Next.js replaces these fields whole, so each page sets them all.
 */
export function pageMetadata(page: {
  title: string
  description?: string
  path: string
  /** The same content as plain text, for AI agents. */
  text?: Record<string, string>
}): Metadata {
  const { title, description, path, text } = page
  const images = [
    {
      url: "/social.png",
      width: 1200,
      height: 630,
      alt: "Def9’s modules as puzzle pieces that lock into one app, beside the words “Install features. Write what’s yours.”",
    },
  ]
  return {
    title: { absolute: searchTitle(title) },
    description,
    alternates: { canonical: path, types: text },
    openGraph: {
      type: "website",
      siteName: appName,
      locale: "en_US",
      url: path,
      title,
      description,
      images,
    },
    twitter: { card: "summary_large_image", title, description, images },
  }
}
