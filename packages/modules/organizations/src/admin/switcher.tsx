import {
  TenantAvatar,
  usePermission,
  useModule,
  useModuleNavigate,
  useTenant,
  type TenantSwitcherProps,
} from "@def9/admin-kit"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@def9/ui/components/dropdown-menu"
import { Icon } from "@def9/ui/components/icon"
import {
  Add01Icon,
  Building06Icon,
  GlobalIcon,
  Tick02Icon,
  UnfoldMoreIcon,
} from "@hugeicons/core-free-icons"
import { useQuery } from "@tanstack/react-query"

import { contract, permissions } from "../contract.ts"
import { useRules } from "./rules.ts"

/**
 * The open organization, in the logo's place at the top of the sidebar. It
 * opens another one the person belongs to, or creates one. Staff also reach
 * the list of every organization, and the admin outside any, which has the
 * app's own logo.
 */
export default function OrganizationSwitcher({ appLogo }: TenantSwitcherProps) {
  const { q } = useModule(contract)
  const tenant = useTenant()
  const browse = usePermission(contract, permissions.organizations.read)
  const navigate = useModuleNavigate("pages")
  const mine = useQuery(q.listOrganizations.queryOptions({}))
  const current = useQuery({
    ...q.getOrganization.queryOptions({}),
    enabled: tenant.id !== null && !tenant.brand,
  })
  // The address names it by its slug, or by its ID in an older link.
  const isOpen = (organization: { id: string; slug: string }) =>
    organization.slug === tenant.id || organization.id === tenant.id
  const shown = tenant.brand ?? current.data ?? mine.data?.find(isOpen)
  const name = tenant.id === null ? "Platform" : (shown?.name ?? "Organization")
  const canCreate = useRules()?.canCreate !== false
  // The list belongs to the platform, not to the open organization.
  const canBrowse = tenant.staff && browse && tenant.id === null
  const canLeave = tenant.staff && tenant.id !== null

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Organization: ${name}`}
        className="flex h-9 w-full min-w-0 items-center gap-space-small overflow-hidden rounded-sm p-space-small text-left text-[0.8125rem] text-foreground outline-none group-data-[collapsible=icon]:h-8! group-data-[collapsible=icon]:p-space-xsmall hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring aria-expanded:bg-accent pointer-coarse:h-11"
      >
        {tenant.id === null ? (
          // As wide as an avatar, so the name starts at the same place.
          <span className="grid h-6 min-w-6 shrink-0 place-items-center">
            {appLogo}
          </span>
        ) : (
          <TenantAvatar name={name} logo={shown?.logo} size="sm" />
        )}
        <span className="min-w-0 flex-1 truncate font-medium">{name}</span>
        <Icon icon={UnfoldMoreIcon} className="size-4 shrink-0" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-56">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Your organizations</DropdownMenuLabel>
          {(mine.data ?? []).map((organization) => (
            <DropdownMenuItem
              key={organization.id}
              onClick={() => {
                if (!isOpen(organization)) tenant.open(organization.slug)
              }}
            >
              <TenantAvatar {...organization} size="sm" />
              <span className="min-w-0 flex-1 truncate">
                {organization.name}
              </span>
              {isOpen(organization) ? (
                <Icon icon={Tick02Icon} className="size-4" />
              ) : null}
            </DropdownMenuItem>
          ))}
          {mine.data?.length === 0 ? (
            <DropdownMenuLabel className="font-normal text-muted-foreground">
              You don’t belong to any yet.
            </DropdownMenuLabel>
          ) : null}
        </DropdownMenuGroup>
        {canCreate || canBrowse || canLeave ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              {canCreate ? (
                <DropdownMenuItem onClick={() => void navigate("/new")}>
                  <Icon icon={Add01Icon} />
                  New organization
                </DropdownMenuItem>
              ) : null}
              {canBrowse ? (
                <DropdownMenuItem onClick={() => void navigate("/all")}>
                  <Icon icon={Building06Icon} />
                  All organizations
                </DropdownMenuItem>
              ) : null}
              {canLeave ? (
                <DropdownMenuItem onClick={() => tenant.open(null)}>
                  <Icon icon={GlobalIcon} />
                  Platform
                </DropdownMenuItem>
              ) : null}
            </DropdownMenuGroup>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
