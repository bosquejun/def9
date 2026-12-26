import { useModuleId, useTenant } from "@def9/admin-kit"
import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from "@def9/ui/components/alert"
import { Button } from "@def9/ui/components/button"
import { Icon } from "@def9/ui/components/icon"
import { Copy01Icon, Tick02Icon } from "@hugeicons/core-free-icons"
import { useState } from "react"

import { formatDate } from "./format.ts"

/** The link of an invite that was just made, to copy and send. */
export function InviteLink({
  title,
  invite,
}: {
  title: string
  invite: { token: string; expiresAt: string }
}) {
  const moduleId = useModuleId()
  const { home } = useTenant()
  const [copied, setCopied] = useState(false)
  const link = `${home}/${moduleId}/join?invite=${encodeURIComponent(invite.token)}`

  return (
    <Alert severity="info">
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>
        <p className="font-mono text-xs break-all">{link}</p>
        <p>
          It shows only now, and works once, until{" "}
          {formatDate(invite.expiresAt)}.
        </p>
      </AlertDescription>
      <AlertAction>
        <Button
          variant="outline"
          size="sm"
          onClick={() =>
            void navigator.clipboard.writeText(link).then(() => setCopied(true))
          }
        >
          <Icon
            icon={copied ? Tick02Icon : Copy01Icon}
            data-icon="inline-start"
          />
          {copied ? "Copied" : "Copy"}
        </Button>
      </AlertAction>
    </Alert>
  )
}
