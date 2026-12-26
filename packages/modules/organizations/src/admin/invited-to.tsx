import { TenantAvatar, useTenant } from "@def9/admin-kit"
import type { ReactNode } from "react"

/** The organization an invite is for, with a sentence about it. */
export function InvitedTo({
  organization: { name, logo },
  children,
}: {
  organization: { name: string; logo: string | null }
  children: ReactNode
}) {
  const { brand } = useTenant()
  const sentence = (
    <p className="text-sm text-pretty text-muted-foreground">{children}</p>
  )
  // The page already has its logo and name at the top.
  if (brand) return sentence
  return (
    <div className="flex items-start gap-space-medium">
      <TenantAvatar name={name} logo={logo} size="lg" />
      <div className="grid min-w-0 gap-space-xsmall">
        <p className="font-semibold wrap-anywhere">{name}</p>
        {sentence}
      </div>
    </div>
  )
}
