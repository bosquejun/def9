import { Def9Error } from "@def9/client"
import { buttonVariants } from "@def9/ui/components/button"
import { Link, type ErrorComponentProps } from "@tanstack/react-router"

import { AccountPage } from "@/components/account-page.tsx"

/** Shown when someone comes back from Google or GitHub, but can't sign in. */
export function SignInFailed({ error }: ErrorComponentProps) {
  return (
    <AccountPage
      title="That didn’t work"
      description={
        <span role="alert">
          {error instanceof Def9Error
            ? error.message
            : "Something unexpected went wrong."}
        </span>
      }
    >
      <Link
        to="/sign-in"
        className={buttonVariants({
          size: "lg",
          className: "justify-self-start",
        })}
      >
        Back to sign in
      </Link>
    </AccountPage>
  )
}
