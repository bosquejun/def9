import {
  usePermission,
  useModule,
  useModuleNavigate,
  useTenant,
} from "@def9/admin-kit"
import { Avatar, AvatarFallback } from "@def9/ui/components/avatar"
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
import { initials } from "./format.ts"

/**
 * The open organization at the top of the sidebar. It opens another one the
 * person belongs to, or creates one. Staff also reach every organization,
 * and the admin outside any.
 */
export default function OrganizationSwitcher() {
  const { q } = useModule(contract)
  const tenant = useTenant()
  const browse = usePermission(contract, permissions.organizations.enter)
  const navigate = useModuleNavigate("pages")
  const mine = useQuery(q.listOrganizations.queryOptions({}))
  const current = useQuery({
    ...q.getOrganization.queryOptions({}),
    enabled: tenant.id !== null,
  })
  const name =
    tenant.id === null
      ? "Whole app"
      : (current.data?.name ??
        mine.data?.find(({ id }) => id === tenant.id)?.name ??
        "Organization")

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Organization: ${name}`}
        className="flex h-10 w-full min-w-0 items-center gap-space-small overflow-hidden rounded-sm p-space-small text-left text-[0.8125rem] text-foreground outline-none group-data-[collapsible=icon]:h-8! group-data-[collapsible=icon]:p-space-xsmall hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring aria-expanded:bg-accent pointer-coarse:h-12"
      >
        <Avatar size="sm" className="rounded-sm after:rounded-sm">
          <AvatarFallback className="rounded-sm text-xs font-medium">
            {tenant.id === null ? (
              <Icon icon={GlobalIcon} className="size-4" />
            ) : (
              initials(name)
            )}
          </AvatarFallback>
        </Avatar>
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
                if (organization.id !== tenant.id) tenant.open(organization.id)
              }}
            >
              <span className="min-w-0 flex-1 truncate">
                {organization.name}
              </span>
              {organization.id === tenant.id ? (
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
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem onClick={() => void navigate("/new")}>
            <Icon icon={Add01Icon} />
            New organization
          </DropdownMenuItem>
          {tenant.staff && browse ? (
            <DropdownMenuItem onClick={() => void navigate("/all")}>
              <Icon icon={Building06Icon} />
              All organizations
            </DropdownMenuItem>
          ) : null}
          {tenant.staff && tenant.id !== null ? (
            <DropdownMenuItem onClick={() => tenant.open(null)}>
              <Icon icon={GlobalIcon} />
              Whole app
            </DropdownMenuItem>
          ) : null}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
