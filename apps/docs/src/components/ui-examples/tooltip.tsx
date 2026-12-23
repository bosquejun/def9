"use client"
import {
  TooltipProvider,
  Tooltip,
  TooltipTrigger,
  TooltipContent,
} from "@def9/ui/components/tooltip"
export default function Example() {
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger className="underline decoration-dotted underline-offset-4">
          Draft
        </TooltipTrigger>
        <TooltipContent>Only editors can see this version.</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}
