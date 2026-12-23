"use client"
import { Badge } from "@def9/ui/components/badge"
export default function Example() {
  return (
    <div className="flex flex-wrap gap-space-small">
      <Badge>Draft</Badge>
      <Badge variant="info">In review</Badge>
      <Badge variant="success">Published</Badge>
    </div>
  )
}
