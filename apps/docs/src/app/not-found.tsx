import { BlockDrawing, Footprint } from "@def9/ui/components/block"
import { buttonVariants } from "@def9/ui/components/button"
import type { Metadata } from "next"
import Link from "next/link"

import HomeLayout from "./(home)/layout"

export const metadata: Metadata = { title: "Page not found" }

export default function NotFound() {
  return (
    <HomeLayout>
      <div className="blueprint-sheet flex flex-1 flex-col items-center justify-center gap-space-xlarge px-space-large py-space-xxlarge text-center">
        <BlockDrawing className="w-52" depth={0}>
          <Footprint />
        </BlockDrawing>
        <div className="grid gap-space-small">
          <h1 className="font-display text-4xl font-bold tracking-tight text-balance">
            There’s no page here
          </h1>
          <p className="text-pretty text-muted-foreground">
            It may have moved, or the address has a typo.
          </p>
        </div>
        <Link href="/docs" className={buttonVariants({ size: "lg" })}>
          Go to the docs
        </Link>
      </div>
    </HomeLayout>
  )
}
