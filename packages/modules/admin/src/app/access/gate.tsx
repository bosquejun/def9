import { Button } from "@def9/ui/components/button"
import { SplashLoader } from "@def9/ui/components/loader"
import { Skeleton } from "@def9/ui/components/skeleton"
import { GrantsContext, TenantContext, type Load } from "@def9/admin-kit/host"
import { useQuery } from "@tanstack/react-query"
import type { ReactNode } from "react"

import { AdminLayout } from "../shell/layout.tsx"
import { Centered, ErrorMessage, Message } from "../shell/messages.tsx"
import { loadedComponent, ModuleView } from "../modules/module-view.tsx"
import { useShell } from "../shell/context.ts"
import { lastTenant } from "../tenants.ts"
import { UsageConsent } from "../usage/consent.tsx"
import { useCountScreens } from "../usage/count-screens.ts"
import { SignInLayout } from "./sign-in-layout.tsx"

/** Gives a screen the open tenant, and where the admin is. */
function useInTenant() {
  const { tenant, open, home } = useShell()
  return (staff: boolean, children: ReactNode) => (
    <TenantContext
      value={{ id: tenant, staff, open, home, last: lastTenant() }}
    >
      {children}
    </TenantContext>
  )
}

/** Decides between the admin, the sign-in screen, and a reason for neither. */
export function Gate() {
  const { access } = useShell()
  const { data, error, refetch, isFetching } = useQuery(access.options)
  const inTenant = useInTenant()
  useCountScreens(
    data?.kind === "allowed" && !error ? data.collectsUsage : false
  )

  if (data?.kind === "allowed" && !error && data.asksAboutUsage)
    return (
      <ModuleView id="admin" fallback={<SplashLoader />}>
        <SignInLayout>
          <UsageConsent />
        </SignInLayout>
      </ModuleView>
    )
  if (data?.kind === "allowed" && !error)
    return inTenant(
      data.staff,
      <GrantsContext value={data.grants}>
        <AdminLayout key={JSON.stringify([data.userId, data.grants])} />
      </GrantsContext>
    )
  if (data?.kind === "signed-out") return inTenant(false, <SignIn />)
  if (data?.kind === "denied") return <Denied />
  if (data?.kind === "choose") return inTenant(false, <ChooseTenant />)
  if (data?.kind === "tenant-denied") return <TenantDenied />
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
      <SignInLayout>
        <Screen onSignedIn={access.refresh} />
      </SignInLayout>
    </ModuleView>
  )
}

/** One of the pages that a module opens to anyone, such as the way back from Google. */
export function AccountPage({ id, load }: { id: string; load: Load }) {
  const Page = loadedComponent(load)
  return useInTenant()(
    false,
    <ModuleView id={id} fallback={<SplashLoader />}>
      <SignInLayout>
        <Page />
      </SignInLayout>
    </ModuleView>
  )
}

/** Someone who may only use the admin inside a tenant picks or creates one. */
function ChooseTenant() {
  const { tenants } = useShell()
  if (!tenants) return <Denied />
  const Start = loadedComponent(tenants.start)
  return (
    <ModuleView id={tenants.id} fallback={<SplashLoader />}>
      <Centered>
        <div className="grid w-full max-w-sm gap-space-xlarge">
          <Start />
          {/* Lines the avatar up with the text above it. */}
          <div className="-mx-space-small">
            <AccountMenu />
          </div>
        </div>
      </Centered>
    </ModuleView>
  )
}

/** The address names a tenant that's gone, or that the visitor can't open. */
function TenantDenied() {
  const { open } = useShell()
  return (
    <Centered>
      <Message title="You can’t open this one">
        <p className="text-sm text-pretty text-muted-foreground">
          It was removed, or you aren’t a member. Ask someone in it for an
          invite.
        </p>
        <Button size="lg" onClick={() => open(null)}>
          Go to the admin
        </Button>
      </Message>
    </Centered>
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
