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
      <DropdownMenuTrigger className="rounded-md border px-space-medium py-space-small">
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
