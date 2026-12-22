"use client"

import { BlockDrawing, Block } from "@def9/ui/components/block"
import { Logo, LogoMark, LogoWordmark } from "@def9/ui/components/logo"
export default function Example() {
  return (
    <div className="flex flex-wrap items-center gap-space-large">
      <Logo className="h-8" />
      <LogoMark className="h-8" />
      <LogoWordmark className="h-6" />
      <BlockDrawing className="w-16">
        <Block tone="accent" />
      </BlockDrawing>
    </div>
  )
}
