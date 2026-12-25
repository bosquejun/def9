import type { Metadata } from "next"

import { DirectoryEntry, DirectoryPlace } from "@/components/directory/entry"
import {
  DirectoryClose,
  DirectoryList,
  DirectoryNote,
  DirectoryOpening,
} from "@/components/directory/sections"
import { JsonLd } from "@/components/json-ld"
import { getMDXComponents } from "@/components/mdx"
import { pageMetadata } from "@/lib/metadata"
import { appName } from "@/lib/shared"
import { directorySlug, markdownUrl, source } from "@/lib/source"
import { articleData } from "@/lib/structured-data"

function directory() {
  const page = source.getPage([directorySlug])
  if (!page) throw new Error("The docs have no directory")
  return page
}

/**
 * The directory of modules, extensions and adapters. Its words are a page in the docs
 * folder, so search, llms.txt and the copy for agents have them too.
 */
export default async function DirectoryPage() {
  const page = directory()
  const { title, seo } = page.data
  const { body: MDX } = await page.data.load()
  const data = articleData({
    path: page.url,
    title,
    description: seo.description,
    trail: [
      { name: appName, path: "/" },
      { name: title, path: page.url },
    ],
    questions: [],
  })
  return (
    <div className="directory blueprint-sheet">
      <JsonLd data={data} />
      <MDX
        components={getMDXComponents({
          DirectoryClose,
          DirectoryEntry,
          DirectoryList,
          DirectoryNote,
          DirectoryOpening,
          DirectoryPlace,
        })}
      />
    </div>
  )
}

export function generateMetadata(): Metadata {
  const { data, url } = directory()
  return pageMetadata({
    ...data.seo,
    path: url,
    text: { "text/markdown": markdownUrl(url) },
  })
}
