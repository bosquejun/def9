"use client"
import { Toaster, toast } from "@def9/ui/components/sonner"
export default function Example() {
  return (
    <>
      <button
        className="rounded-md border px-space-medium py-space-small"
        onClick={() => toast.success("Draft saved")}
      >
        Show confirmation
      </button>
      <Toaster />
    </>
  )
}
