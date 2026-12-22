"use client"
import { Copy01Icon } from "@hugeicons/core-free-icons"
import { useState } from "react"
import { Button } from "@def9/ui/components/button"
import {
  TooltipProvider,
  Tooltip,
  TooltipTrigger,
  TooltipContent,
} from "@def9/ui/components/tooltip"
import { Icon } from "@def9/ui/components/icon"
export default function Example() {
  const [saved, setSaved] = useState(false)
  return (
    <TooltipProvider>
      <div className="flex flex-wrap items-center gap-space-small">
        <Button onClick={() => setSaved(true)} disabled={saved}>
          {saved ? "Saved" : "Save draft"}
        </Button>
        <Button variant="outline" onClick={() => setSaved(false)}>
          Reset
        </Button>
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size="icon"
                aria-label="Copy draft"
                onClick={() => navigator.clipboard.writeText("Design review")}
              />
            }
          >
            <Icon icon={Copy01Icon} />
          </TooltipTrigger>
          <TooltipContent>Copy draft</TooltipContent>
        </Tooltip>
      </div>
    </TooltipProvider>
  )
}
