import {
  DocsBody,
  DocsDescription,
  DocsPage,
  DocsTitle,
  MarkdownCopyButton,
} from "fumadocs-ui/layouts/docs/page"
import { createRelativeLink } from "fumadocs-ui/mdx"
import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { getMDXComponents } from "@/components/mdx"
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
      <DocsTitle>{page.data.title}</DocsTitle>
      <DocsDescription className="mb-0">
        {page.data.description}
      </DocsDescription>
      <div className="flex border-b pb-space-xlarge">
        <MarkdownCopyButton markdownUrl={markdownUrl(page.url)} />
      </div>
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
  const { title, description } = (await findPage(props)).data
  return { title, description }
}
