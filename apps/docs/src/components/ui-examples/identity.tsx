"use client"
import { Avatar, AvatarFallback } from "@def9/ui/components/avatar"
export default function Example() {
  return (
    <Avatar role="img" aria-label="Jo Cruz">
      <AvatarFallback>JC</AvatarFallback>
    </Avatar>
  )
}
