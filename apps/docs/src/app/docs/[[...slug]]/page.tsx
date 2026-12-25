import {
  DocsBody,
  DocsDescription,
  DocsPage,
  DocsTitle,
  MarkdownCopyButton,
} from "fumadocs-ui/layouts/spacious/page"
import { createRelativeLink } from "fumadocs-ui/mdx"
import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { HeaderDrawing } from "@/components/header-drawing"
import { JsonLd } from "@/components/json-ld"
import { LastUpdated } from "@/components/last-updated"
import { getMDXComponents } from "@/components/mdx"
import { lastUpdated } from "@/lib/dates"
import { pageMetadata } from "@/lib/metadata"
import { appName, directoryRoute, docsRoute } from "@/lib/shared"
import { markdownUrl, source } from "@/lib/source"
import { articleData, commonQuestions } from "@/lib/structured-data"

type Props = { params: Promise<{ slug?: string[] }> }

async function findPage({ params }: Props) {
  return source.getPage((await params).slug) ?? notFound()
}

type DocsPageData = Awaited<ReturnType<typeof findPage>>

/** The home page, the docs, then each page above this one and itself. */
function trailTo({ slugs }: DocsPageData) {
  const below = slugs.map((_, index) =>
    source.getPage(slugs.slice(0, index + 1))
  )
  return [
    { name: appName, path: "/" },
    { name: "Docs", path: docsRoute },
    ...below.flatMap((page) =>
      page ? [{ name: page.data.title, path: page.url }] : []
    ),
  ]
}

export default async function Page(props: Props) {
  const page = await findPage(props)
  const { body: MDX, toc } = await page.data.load()
  const updated = await lastUpdated(page)

  const data = articleData({
    path: page.url,
    title: page.data.title,
    description: page.data.seo.description,
    trail: trailTo(page),
    questions: commonQuestions(await page.data.getText("processed")),
    modified: updated,
  })

  return (
    <DocsPage toc={toc}>
      <JsonLd data={data} />
      <header className="docs-header blueprint-sheet flex justify-between gap-space-xlarge border-b pb-space-xlarge max-sm:flex-col-reverse sm:items-center">
        <div className="flex min-w-0 flex-col items-start gap-space-large">
          <DocsTitle className="font-display text-4xl font-bold tracking-tight text-balance">
            {page.data.title}
          </DocsTitle>
          <DocsDescription className="mb-0 text-pretty">
            {page.data.description}
          </DocsDescription>
          <MarkdownCopyButton markdownUrl={markdownUrl(page.url)} />
        </div>
        <HeaderDrawing slugs={page.slugs} />
      </header>
      <DocsBody>
        <MDX
          components={getMDXComponents({ a: createRelativeLink(source, page) })}
        />
      </DocsBody>
      {updated && <LastUpdated date={updated} />}
    </DocsPage>
  )
}

export function generateStaticParams() {
  return source
    .getPages()
    .filter(({ url }) => url !== directoryRoute)
    .map(({ slugs }) => ({ slug: slugs }))
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { data, url } = await findPage(props)
  return pageMetadata({
    ...data.seo,
    path: url,
    text: { "text/markdown": markdownUrl(url) },
  })
}
