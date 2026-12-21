import type { Metadata } from "next"

import { appName, siteUrl } from "./shared.ts"

/**
 * A page's own title, description and address, for search engines and link
 * previews. Next.js replaces these fields whole, so each page sets them all.
 */
export function pageMetadata(page: {
  title: string
  description?: string
  path: string
}): Metadata {
  const { title, description, path } = page
  const images = [
    {
      url: "/social.png",
      width: 1200,
      height: 630,
      alt: "Def9’s modules as puzzle pieces that lock into one app, beside the words “Install features. Write what’s yours.”",
    },
  ]
  return {
    title,
    description,
    alternates: { canonical: path },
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

/** What Def9 is, in the form search engines read. */
export const structuredData = (description: string) => ({
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "WebSite", name: appName, url: siteUrl, description },
    {
      "@type": "SoftwareSourceCode",
      name: appName,
      url: siteUrl,
      description,
      programmingLanguage: "TypeScript",
      runtimePlatform: "Node.js",
      license: "https://opensource.org/license/mit",
    },
  ],
})
