"use client"

import { Alert, AlertTitle, AlertDescription } from "@def9/ui/components/alert"
import { FormMessage } from "@def9/ui/components/form-message"
import { Toaster, toast } from "@def9/ui/components/sonner"
import { Button } from "@def9/ui/components/button"
export default function Example() {
  return (
    <div className="grid justify-items-start gap-space-medium">
      <Alert>
        <AlertTitle>Draft saved locally</AlertTitle>
        <AlertDescription>Reconnect to publish your changes.</AlertDescription>
      </Alert>
      <FormMessage error="Publish failed. Check your connection." />
      <Button variant="outline" onClick={() => toast.success("Draft saved")}>
        Save a copy
      </Button>
      <Toaster />
    </div>
  )
}
