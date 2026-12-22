"use client"

import {
  Breadcrumb,
  BreadcrumbList,
  BreadcrumbItem,
  BreadcrumbPage,
  BreadcrumbSeparator,
  BreadcrumbLink,
} from "@def9/ui/components/breadcrumb"
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@def9/ui/components/dropdown-menu"
import { Button } from "@def9/ui/components/button"
import { Separator } from "@def9/ui/components/separator"
export default function Example() {
  return (
    <div className="grid justify-items-start gap-space-medium">
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink href="/docs/ui" target="_top">
              UI
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage>Navigation</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
      <Separator />
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="outline" />}>
          Sort by
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem>Title</DropdownMenuItem>
          <DropdownMenuItem>Last edited</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
