import { useModule, useTenant } from "@def9/admin-kit"
import { Button } from "@def9/ui/components/button"
import { Icon } from "@def9/ui/components/icon"
import { SplashLoader } from "@def9/ui/components/loader"
import { Separator } from "@def9/ui/components/separator"
import { ArrowRight01Icon } from "@hugeicons/core-free-icons"
import { useQuery } from "@tanstack/react-query"
import { useEffect } from "react"

import { contract } from "../contract.ts"
import { CreateOrganizationForm } from "./create.tsx"
import { AcceptInviteForm, inviteInAddress } from "./join.tsx"

/**
 * Before someone who runs their own organization opens one. It returns to
 * the last one they opened, or their only one, without asking. Otherwise
 * they pick one, join with an invite, or create their first.
 */
export default function Start() {
  const { q } = useModule(contract)
  const { open, last } = useTenant()
  const invite = inviteInAddress()
  const mine = useQuery(q.listOrganizations.queryOptions({}))
  const organizations = mine.data ?? []
  // An ID is what this device remembered before organizations had slugs.
  const known =
    organizations.find(({ id, slug }) => slug === last || id === last) ??
    (organizations.length === 1 ? organizations[0] : undefined)
  const goTo = invite ? undefined : known?.slug

  useEffect(() => {
    if (goTo) open(goTo)
  }, [goTo, open])

  if (mine.isPending || goTo) return <SplashLoader />
  if (invite) {
    return (
      <Screen
        title="Join an organization"
        description="Someone in it sent you this invite. It works once."
      >
        <AcceptInviteForm />
      </Screen>
    )
  }
  if (organizations.length) {
    return (
      <Screen title="Choose an organization">
        <ul className="grid gap-space-xsmall">
          {organizations.map((organization) => (
            <li key={organization.id}>
              <Button
                variant="outline"
                size="lg"
                className="w-full justify-between"
                onClick={() => open(organization.slug)}
              >
                <span className="truncate">{organization.name}</span>
                <Icon icon={ArrowRight01Icon} data-icon="inline-end" />
              </Button>
            </li>
          ))}
        </ul>
      </Screen>
    )
  }
  return (
    <Screen
      title="Create your organization"
      description="You run it from here: its members, their roles, and its data."
    >
      <CreateOrganizationForm />
      <Separator />
      <p className="text-sm text-pretty text-muted-foreground">
        Joining someone else’s? Open the invite link they sent you.
      </p>
    </Screen>
  )
}

function Screen({
  title,
  description,
  children,
}: {
  title: string
  description?: string
  children: React.ReactNode
}) {
  return (
    <div className="grid w-full max-w-sm gap-space-large">
      <div className="grid gap-space-xsmall">
        <h1 className="text-xl font-semibold text-balance">{title}</h1>
        {description ? (
          <p className="text-sm text-pretty text-muted-foreground">
            {description}
          </p>
        ) : null}
      </div>
      {children}
    </div>
  )
}
