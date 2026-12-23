"use client"
import { Button } from "@def9/ui/components/button"
import { Icon } from "@def9/ui/components/icon"
import { FloppyDiskIcon, Tick02Icon } from "@hugeicons/core-free-icons"
import { useState } from "react"
export default function Example() {
  const [saved, setSaved] = useState(false)
  return (
    <div className="flex flex-wrap items-center justify-center gap-space-small">
      <Button disabled={saved} onClick={() => setSaved(true)}>
        <Icon icon={saved ? Tick02Icon : FloppyDiskIcon} />
        {saved ? "Saved" : "Save draft"}
      </Button>
      <Button variant="outline" onClick={() => setSaved(false)}>
        Reset
      </Button>
      <Button variant="ghost" disabled>
        Publish
      </Button>
    </div>
  )
}
