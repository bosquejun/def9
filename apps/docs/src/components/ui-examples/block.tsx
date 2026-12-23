"use client"
import { BlockDrawing, Block, Footprint } from "@def9/ui/components/block"
export default function Example() {
  return (
    <div className="flex items-center justify-center gap-space-large">
      <BlockDrawing className="w-24 max-w-[40%]" depth={0}>
        <Footprint />
      </BlockDrawing>
      <BlockDrawing className="w-24 max-w-[40%]">
        <Block tone="accent" />
      </BlockDrawing>
    </div>
  )
}
