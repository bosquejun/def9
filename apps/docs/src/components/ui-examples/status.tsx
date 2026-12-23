"use client"

import { Alert, AlertTitle, AlertDescription } from "@def9/ui/components/alert"

export default function Example() {
  return (
    <div className="grid gap-space-small">
      <Alert severity="info">
        <AlertTitle>Draft saved locally</AlertTitle>
        <AlertDescription>Reconnect to sync your changes.</AlertDescription>
      </Alert>
      <Alert severity="success">
        <AlertTitle>Changes published</AlertTitle>
        <AlertDescription>Your team can see the new version.</AlertDescription>
      </Alert>
      <Alert severity="warning">
        <AlertTitle>Unsaved changes</AlertTitle>
        <AlertDescription>Save your draft before leaving.</AlertDescription>
      </Alert>
      <Alert severity="error">
        <AlertTitle>Publish failed</AlertTitle>
        <AlertDescription>
          Check your connection and try again.
        </AlertDescription>
      </Alert>
    </div>
  )
}
