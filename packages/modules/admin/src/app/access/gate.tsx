import { Button } from "@def9/ui/components/button"
import { SplashLoader } from "@def9/ui/components/loader"
import { Skeleton } from "@def9/ui/components/skeleton"
import { useQuery } from "@tanstack/react-query"

import { AdminLayout } from "../shell/layout.tsx"
import { Centered, ErrorMessage, Message } from "../shell/messages.tsx"
import { loadedComponent, ModuleView } from "../modules/module-view.tsx"
import { useShell } from "../shell/context.ts"

/** Decides between the admin, the sign-in screen, and a reason for neither. */
export function Gate() {
  const { access } = useShell()
  const { data, error, refetch, isFetching } = useQuery(access.options)

  if (data === "allowed") return <AdminLayout />
  if (data === "signed-out") return <SignIn />
  if (data === "denied") return <Denied />
  if (!error || isFetching) return <SplashLoader />
  return (
    <Centered>
      <ErrorMessage error={error}>
        <Button size="lg" onClick={() => void refetch()}>
          Try again
        </Button>
      </ErrorMessage>
    </Centered>
  )
}

function SignIn() {
  const { access, account } = useShell()
  if (!account) {
    return (
      <Centered>
        <Message title="Nobody can sign in here yet">
          <p className="text-sm text-muted-foreground">
            No installed module has a sign-in screen. The one that provides auth
            needs an account in its defineAdmin().
          </p>
        </Message>
      </Centered>
    )
  }
  const Screen = loadedComponent(account.signIn)
  return (
    <ModuleView id={account.id} fallback={<SplashLoader />}>
      <Centered>
        <Screen onSignedIn={access.refresh} />
      </Centered>
    </ModuleView>
  )
}

function Denied() {
  return (
    <Centered>
      <Message title="You don’t have access">
        <p className="text-sm text-pretty text-muted-foreground">
          Your account can’t open the admin. Ask an admin for a role with the
          “Open the admin” permission.
        </p>
        {/* Lines the avatar up with the text above it. */}
        <div className="-mx-space-small w-full">
          <AccountMenu />
        </div>
      </Message>
    </Centered>
  )
}

export function AccountMenu() {
  const { access, account } = useShell()
  if (!account) return null
  const Menu = loadedComponent(account.menu)
  return (
    <ModuleView
      id={account.id}
      part="section"
      fallback={<Skeleton className="h-10 w-full" />}
    >
      <Menu onSignedOut={access.refresh} />
    </ModuleView>
  )
}
