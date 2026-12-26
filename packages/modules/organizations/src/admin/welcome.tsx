import { Alert, AlertDescription, AlertTitle } from "@def9/ui/components/alert"

import { InvitedTo } from "./invited-to.tsx"
import { inviteInAddress, useInvite } from "./invite.ts"

/** Tells a visitor with an invite link what it's for before they sign in. */
export default function Welcome() {
  const token = inviteInAddress()
  return token ? <Invited token={token} /> : null
}

function Invited({ token }: { token: string }) {
  const invite = useInvite(token)
  if (!invite) {
    return (
      <Alert severity="warning" className="mt-space-small">
        <AlertTitle>This invite doesn’t work</AlertTitle>
        <AlertDescription>
          It was used or revoked, or it has expired. Ask for a new one.
        </AlertDescription>
      </Alert>
    )
  }
  return (
    <InvitedTo organization={invite.organization}>
      {invite.asOwner
        ? "You’re invited as its owner, with full access to everything in it."
        : "You’re invited as a member."}
    </InvitedTo>
  )
}
