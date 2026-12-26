import { useModule } from "@def9/admin-kit"
import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from "@def9/ui/components/alert"
import { Button } from "@def9/ui/components/button"
import { useMutation } from "@tanstack/react-query"

import { contract } from "../contract.ts"

/**
 * Shown when adding a way to sign in needs a newer sign-in than this one, so
 * that someone at an unlocked computer can't add theirs.
 */
export function SignInAgain() {
  const { q } = useModule(contract)
  const signOut = useMutation({
    ...q.signOut.mutationOptions({ invalidate: false }),
    // The sign-in screen then shows at this address, and leads back here.
    onSuccess: () => window.location.reload(),
  })
  return (
    <Alert severity="warning" role="alert">
      <AlertTitle>Sign in again first</AlertTitle>
      <AlertDescription>
        {signOut.error?.message ??
          "Adding a way to sign in takes a sign-in from the last 15 minutes. You come back to this page."}
      </AlertDescription>
      <AlertAction>
        <Button
          variant="outline"
          disabled={signOut.isPending}
          onClick={() => signOut.mutate({})}
        >
          Sign in again
        </Button>
      </AlertAction>
    </Alert>
  )
}
