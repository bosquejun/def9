"use client"
import { Alert, AlertTitle, AlertDescription } from "@def9/ui/components/alert"
export default function Example() {
  return (
    <Alert>
      <AlertTitle>Draft saved locally</AlertTitle>
      <AlertDescription>Reconnect to publish your changes.</AlertDescription>
    </Alert>
  )
}
