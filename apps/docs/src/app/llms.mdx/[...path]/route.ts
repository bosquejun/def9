import { docsLlms } from "@/lib/source"

export const revalidate = false
export const dynamicParams = false

type Context = { params: Promise<{ path: string[] }> }

export async function GET(_request: Request, { params }: Context) {
  const { path } = await params
  return (
    (await docsLlms.serve(`/${path.join("/")}`)) ??
    new Response(null, { status: 404 })
  )
}

export async function generateStaticParams() {
  const files = await docsLlms.files()
  return files
    .filter((file) => !/^\/llms(-full)?\.txt$/.test(file))
    .map((file) => ({ path: decodeURI(file).slice(1).split("/") }))
}
