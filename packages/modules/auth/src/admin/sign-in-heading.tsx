import { useTenant } from "@def9/admin-kit"
import type { ReactNode } from "react"

/**
 * Names what the form is for, and the organization when the page is one's. A
 * visitor with an invite link isn't in it yet, and none is open.
 */
export function SignInHeading({
  action,
  children,
}: {
  action: "Sign in" | "Create an account"
  children: ReactNode
}) {
  const { id, brand } = useTenant()
  const joining = id === null
  return (
    <header className="grid gap-space-small">
      <h1 className="text-2xl font-semibold tracking-tight text-balance wrap-anywhere">
        {action}
        {brand ? ` to ${joining ? "join " : ""}${brand.name}` : null}
      </h1>
      {children}
    </header>
  )
}
