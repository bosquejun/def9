import { directoryRoute } from "@/lib/shared"
import { oldMarkdownUrl, markdownUrl, pageMarkdown, source } from "@/lib/source"

export const revalidate = false
export const dynamicParams = false

type Context = { params: Promise<{ path: string[] }> }

/** Each page's Markdown, by the addresses it's served at. */
const copies = new Map(
  source.getPages().flatMap((page) =>
    [
      markdownUrl(page.url),
      // The directory moved here after these addresses did.
      ...(page.url === directoryRoute ? [] : [oldMarkdownUrl(page.url)]),
    ].map((url) => [url, page] as const)
  )
)

export async function GET(_request: Request, { params }: Context) {
  const page = copies.get(`/${(await params).path.join("/")}`)
  if (!page) return new Response(null, { status: 404 })
  return new Response(await pageMarkdown(page), {
    headers: { "Content-Type": "text/markdown; charset=utf-8" },
  })
}

export function generateStaticParams() {
  return [...copies.keys()].map((url) => ({ path: url.slice(1).split("/") }))
}
