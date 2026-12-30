"use client"

import { ProviderMark } from "@def9/ui/components/provider-mark"

export default function Example() {
  return (
    <div className="flex items-center justify-center gap-space-xlarge">
      <span className="flex items-center gap-space-small">
        <ProviderMark provider="google" className="size-5" />
        Google
      </span>
      <span className="flex items-center gap-space-small">
        <ProviderMark provider="github" className="size-5" />
        GitHub
      </span>
      <span className="flex items-center gap-space-small">
        <ProviderMark provider="clerk" className="size-5" />
        Clerk
      </span>
    </div>
  )
}
