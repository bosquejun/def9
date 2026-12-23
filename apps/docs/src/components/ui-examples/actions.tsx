"use client"
import { Button } from "@def9/ui/components/button"
import { useState } from "react"
export default function Example() {
  const [saved, setSaved] = useState(false)
  return (
    <div className="flex flex-wrap items-center gap-space-small">
      <Button disabled={saved} onClick={() => setSaved(true)}>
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
