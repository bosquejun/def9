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
import { getMDXComponents } from "@/components/mdx"
import { pageMetadata } from "@/lib/metadata"
import { markdownUrl, source } from "@/lib/source"

type Props = { params: Promise<{ slug?: string[] }> }

async function findPage({ params }: Props) {
  return source.getPage((await params).slug) ?? notFound()
}

export default async function Page(props: Props) {
  const page = await findPage(props)
  const { body: MDX, toc } = await page.data.load()

  return (
    <DocsPage toc={toc}>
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
    </DocsPage>
  )
}

export function generateStaticParams() {
  return source.generateParams()
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { data, url } = await findPage(props)
  return pageMetadata({
    title: data.title,
    description: data.description,
    path: url,
  })
}
