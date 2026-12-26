import { Button } from "@def9/ui/components/button"
import { FormMessage } from "@def9/ui/components/form-message"
import { useEffect, useRef, useState } from "react"

import { useShell } from "../shell/context.ts"
import { ShareSwitch, UsageDocsLink } from "./share-switch.tsx"
import { useSaveUsage } from "./use-usage.ts"

/** Asks the first admin what the app may share. Nothing is sent before that. */
export function UsageConsent() {
  const { access } = useShell()
  const [shares, setShares] = useState(true)
  const { save, saving, error } = useSaveUsage(() => void access.refresh())
  const busy = saving !== undefined
  // The screen replaces the setup form, so say what it is.
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => heading.current?.focus(), [])

  return (
    <form
      noValidate
      className="grid gap-space-large"
      onSubmit={(event) => {
        event.preventDefault()
        save(shares)
      }}
    >
      <header className="grid gap-space-xsmall">
        <h1
          ref={heading}
          tabIndex={-1}
          className="text-2xl font-semibold tracking-tight outline-none"
        >
          Help improve Def9
        </h1>
        <p className="text-sm text-pretty text-muted-foreground">
          This app sends nothing until you continue. You can change this later
          in Settings.
        </p>
      </header>
      <ShareSwitch checked={shares} onChange={setShares} disabled={busy} />
      <FormMessage error={error} />
      <Button className="h-11 text-sm" type="submit" disabled={busy}>
        {busy ? "Saving…" : "Continue"}
      </Button>
      <UsageDocsLink />
    </form>
  )
}
