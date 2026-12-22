import type { MetadataRoute } from "next"

import { lastUpdated } from "@/lib/dates"
import { siteUrl } from "@/lib/shared"
import { source } from "@/lib/source"

export const dynamic = "force-static"

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const docs = source.getPages().map(async (page) => ({
    url: new URL(page.url, siteUrl).href,
    lastModified: await lastUpdated(page),
  }))
  return [{ url: new URL("/", siteUrl).href }, ...(await Promise.all(docs))]
}
