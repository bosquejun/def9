"use client"

import {
  Avatar,
  AvatarBadge,
  AvatarFallback,
  AvatarGroup,
  AvatarGroupCount,
} from "@def9/ui/components/avatar"

export default function Example() {
  return (
    <div className="flex items-center justify-center gap-space-xlarge">
      <Avatar size="lg" role="img" aria-label="Jo Cruz, online">
        <AvatarFallback>JC</AvatarFallback>
        <AvatarBadge />
      </Avatar>
      <AvatarGroup aria-label="Reviewers" role="group">
        <Avatar role="img" aria-label="Sam Lee">
          <AvatarFallback>SL</AvatarFallback>
        </Avatar>
        <Avatar role="img" aria-label="Lia Ramos">
          <AvatarFallback>LR</AvatarFallback>
        </Avatar>
        <AvatarGroupCount>+3</AvatarGroupCount>
      </AvatarGroup>
    </div>
  )
}
