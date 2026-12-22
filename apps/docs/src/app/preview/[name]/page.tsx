import type { Metadata } from "next"

import { PreviewExample } from "@/components/preview-example"
import { previewNames, type PreviewName } from "@/lib/previews"

type Props = { params: Promise<{ name: string }> }

export const dynamicParams = false

export function generateStaticParams() {
  return previewNames.map((name) => ({ name }))
}

/** Shown in a docs page's frame, so search engines should list that page. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { name } = await params
  return { title: `${name} preview`, robots: { index: false } }
}

export default async function Preview({ params }: Props) {
  const { name } = await params
  return (
    <main className="grid min-h-svh items-center p-space-large">
      <PreviewExample name={name as PreviewName} />
    </main>
  )
}
