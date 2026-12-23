"use client"

import { Toaster, toast } from "@def9/ui/components/sonner"

const messages = [
  ["info", "Draft saved locally", "Reconnect to sync your changes."],
  ["success", "Changes published", "Your team can see the new version."],
  ["warning", "Unsaved changes", "Save your draft before leaving."],
  ["error", "Publish failed", "Check your connection and try again."],
] as const

export default function Example() {
  return (
    <>
      <div className="flex flex-wrap justify-center gap-space-small">
        {messages.map(([level, title, description]) => (
          <button
            key={level}
            type="button"
            className="rounded-sm border border-input bg-card px-space-medium py-space-small text-sm capitalize hover:bg-accent focus-visible:outline-2"
            onClick={() => toast[level](title, { description })}
          >
            {level}
          </button>
        ))}
      </div>
      <Toaster />
    </>
  )
}
