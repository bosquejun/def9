import { useTenant } from "@def9/admin-kit"
import { Button } from "@def9/ui/components/button"
import { SplashLoader } from "@def9/ui/components/loader"
import { Skeleton } from "@def9/ui/components/skeleton"
import {
  GrantsContext,
  TenantContext,
  type Load,
  type TenantBrand,
} from "@def9/admin-kit/host"
import { useQuery } from "@tanstack/react-query"
import { useEffect, useState, type ReactNode } from "react"

import { lastBrand } from "../brand/query.ts"
import { useTabIcon } from "../brand/tab.ts"
import { AdminLayout } from "../shell/layout.tsx"
import { Centered, ErrorMessage, Message } from "../shell/messages.tsx"
import { loadedComponent, ModuleView } from "../modules/module-view.tsx"
import { useShell } from "../shell/context.ts"
import { lastTenant } from "../tenants.ts"
import { UsageConsent } from "../usage/consent.tsx"
import { useCountScreens } from "../usage/count-screens.ts"
import { SignInLayout } from "./sign-in-layout.tsx"

/** Gives a screen the open tenant, the brand it carries, and where the admin is. */
function InTenant({
  brand,
  staff = false,
  children,
}: {
  brand: TenantBrand | null
  staff?: boolean
  children: ReactNode
}) {
  const { tenant, open, home } = useShell()
  useTabIcon(brand)
  return (
    <TenantContext
      value={{ id: tenant, brand, staff, open, home, last: lastTenant() }}
    >
      {children}
    </TenantContext>
  )
}

/** What someone sees who can't use the admin, or can't yet. */
const outside = {
  "signed-out": SignIn,
  denied: Denied,
  choose: ChooseTenant,
  "tenant-denied": TenantDenied,
}

/** Decides between the admin, the sign-in screen, and a reason for neither. */
export function Gate() {
  const { access, brand: brandQuery, tenant, tenants } = useShell()
  const { data, error, refetch, isFetching } = useQuery(access.options)
  const { data: brand } = useQuery(brandQuery)
  const allowed = data?.kind === "allowed" && !error
  useCountScreens(allowed ? data.collectsUsage : false)
  const wholeApp = allowed && tenant === null
  useEffect(() => {
    // In an app with tenants, the page starts without a logo in its loaders.
    // They get the app's own once someone works in the whole app, or at once
    // when tenants have no brand.
    if (tenants) {
      document.documentElement.classList.toggle(
        "def9-no-logo",
        tenants.brand !== undefined && !wholeApp
      )
    }
  }, [tenants, wholeApp])

  // A question about the whole app, so it never carries a tenant's brand.
  if (allowed && data.asksAboutUsage)
    return (
      <ModuleView id="admin" fallback={<SplashLoader />}>
        <SignInLayout>
          <UsageConsent />
        </SignInLayout>
      </ModuleView>
    )
  // Anything sooner would show the app's logo first on a tenant's page.
  if (brand === undefined) return <SplashLoader />
  if (allowed)
    return (
      // An invite link has the brand of a tenant that isn't open.
      <InTenant brand={tenant === null ? null : brand} staff={data.staff}>
        <GrantsContext value={data.grants}>
          <AdminLayout key={JSON.stringify([data.userId, data.grants])} />
        </GrantsContext>
      </InTenant>
    )
  const Screen = data && data.kind !== "allowed" && outside[data.kind]
  if (!Screen && (!error || isFetching)) return <SplashLoader />
  return (
    <InTenant brand={brand}>
      {Screen ? (
        <Screen />
      ) : (
        <Centered>
          <ErrorMessage error={error}>
            <Button size="lg" onClick={() => void refetch()}>
              Try again
            </Button>
          </ErrorMessage>
        </Centered>
      )}
    </InTenant>
  )
}

function SignIn() {
  const { access, account, tenants, tenant } = useShell()
  const { brand } = useTenant()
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
  const Welcome = tenants?.welcome && loadedComponent(tenants.welcome)
  return (
    <ModuleView id={account.id} fallback={<SplashLoader />}>
      <SignInLayout>
        <Screen
          onSignedIn={access.refresh}
          // A new account couldn't open a tenant that didn't invite it.
          offerSignUp={tenants !== undefined && tenant === null}
          // Without an open tenant, only a working invite gives the page a brand.
          invite={
            tenant === null && brand
              ? (tenants?.invite?.() ?? undefined)
              : undefined
          }
        >
          {Welcome ? (
            // The form waits for it, since it would move when it arrives.
            <ModuleView id={tenants.id} part="inline" fallback={false}>
              <Welcome />
            </ModuleView>
          ) : null}
        </Screen>
      </SignInLayout>
    </ModuleView>
  )
}

/** One of the pages that a module opens to anyone, such as the way back from Google. */
export function AccountPage({ id, load }: { id: string; load: Load }) {
  const Page = loadedComponent(load)
  const [brand] = useState(lastBrand)
  return (
    <InTenant brand={brand}>
      <ModuleView id={id} fallback={<SplashLoader />}>
        <SignInLayout>
          <Page />
        </SignInLayout>
      </ModuleView>
    </InTenant>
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
  const { brand } = useTenant()
  return (
    <Centered>
      <Message
        title={
          brand ? `You can’t open ${brand.name}` : "You can’t open this one"
        }
      >
        <p className="text-sm text-pretty text-muted-foreground">
          {brand
            ? "You aren’t a member. Ask someone in it for an invite."
            : "It was removed, or you aren’t a member. Ask someone in it for an invite."}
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
