"use client"
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@def9/ui/components/dropdown-menu"
import { useState } from "react"
export default function Example() {
  const [sort, setSort] = useState("Title")
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="rounded-sm border border-input bg-card px-space-medium py-space-small text-sm font-medium shadow-xs hover:bg-accent focus-visible:outline-2">
        Sort by {sort}
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        {["Title", "Last edited", "Owner"].map((item) => (
          <DropdownMenuItem key={item} onClick={() => setSort(item)}>
            {item}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
