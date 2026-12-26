import { TenantAvatar, useModule, useTenant } from "@def9/admin-kit"
import { Button } from "@def9/ui/components/button"
import { Icon } from "@def9/ui/components/icon"
import { SplashLoader } from "@def9/ui/components/loader"
import { Separator } from "@def9/ui/components/separator"
import { cn } from "@def9/ui/lib/utils"
import { ArrowRight01Icon } from "@hugeicons/core-free-icons"
import { useQuery } from "@tanstack/react-query"
import { useEffect, useRef } from "react"

import { contract } from "../contract.ts"
import { CreateOrganizationForm } from "./create-form.tsx"
import { inviteInAddress } from "./invite.ts"
import { joinDescription, joinTitle, JoinWithInvite } from "./join.tsx"
import { useLoadedRules } from "./rules.ts"

/**
 * Before someone who runs their own organization opens one. It returns to
 * the last one they opened, or their only one, without asking. Otherwise
 * they pick one, join with an invite, or create their first.
 */
export default function Start() {
  const { q } = useModule(contract)
  const { open, last, brand } = useTenant()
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
        title={brand ? `Join ${brand.name}` : joinTitle}
        description={brand ? undefined : joinDescription}
        className={brand ? "gap-space-medium" : undefined}
      >
        <JoinWithInvite token={invite} />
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
                <span className="flex min-w-0 items-center gap-space-small">
                  <TenantAvatar {...organization} size="sm" />
                  <span className="truncate">{organization.name}</span>
                </span>
                <Icon icon={ArrowRight01Icon} data-icon="inline-end" />
              </Button>
            </li>
          ))}
        </ul>
      </Screen>
    )
  }
  return <First />
}

/** For someone who belongs to no organization yet. */
function First() {
  const { canCreate } = useLoadedRules()
  if (!canCreate) {
    return (
      <Screen
        title="You’re not in an organization yet"
        description="To join yours, open the invite link that someone sent you, or ask for one."
      />
    )
  }
  return (
    <Screen
      title="Create your organization"
      description="You become its owner, with full access to its members, their roles, and its data."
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
  className,
  children,
}: {
  title: string
  description?: string
  className?: string
  children?: React.ReactNode
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    // The sign-in form had the focus before. A form here takes it itself.
    if (document.activeElement === document.body) heading.current?.focus()
  }, [])
  return (
    <div className={cn("grid w-full max-w-sm gap-space-large", className)}>
      <div className="grid gap-space-xsmall">
        <h1
          ref={heading}
          tabIndex={-1}
          className="text-xl font-semibold text-balance wrap-anywhere"
        >
          {title}
        </h1>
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
