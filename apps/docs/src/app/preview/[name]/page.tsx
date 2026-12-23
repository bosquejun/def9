import type { Metadata } from "next"

import { PreviewExample } from "@/components/preview-example"
import { templateNames, previewNames, type PreviewName } from "@/lib/previews"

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
    <main className="grid min-h-svh grid-cols-1 items-center p-space-large">
      <div
        className={
          (templateNames as readonly string[]).includes(name)
            ? "min-w-0"
            : "mx-auto grid w-full max-w-lg justify-items-center [&>label]:w-full [&>div]:w-full [&>div.flex]:justify-center"
        }
      >
        <PreviewExample name={name as PreviewName} />
      </div>
    </main>
  )
}
