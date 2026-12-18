import { useModule, type AccountMenuProps } from "@def9/admin-kit"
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
import { Skeleton } from "@def9/ui/components/skeleton"
import { useMutation, useQuery } from "@tanstack/react-query"
import { Logout01Icon, MoreVerticalIcon } from "@hugeicons/core-free-icons"
import { Icon } from "@def9/ui/components/icon"

import { contract } from "../contract.ts"

/**
 * Who is signed in, and a way out. It also shows where there is no sidebar, to
 * someone without access, so it can't use the sidebar's components.
 */
export default function AccountMenu({ onSignedOut }: AccountMenuProps) {
  const { q } = useModule(contract)
  const { data, isPending } = useQuery(q.getSession.queryOptions())
  const signOut = useMutation({
    ...q.signOut.mutationOptions({ invalidate: false }),
    onSuccess: onSignedOut,
  })
  const name = data?.user.name ?? data?.user.email ?? "Account"

  if (isPending) return <Skeleton className="h-10 w-full" />
  return (
    <div className="grid w-full gap-space-xsmall">
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={`Account: ${name}`}
          className="flex h-10 w-full min-w-0 items-center gap-space-small overflow-hidden rounded-sm p-space-small text-left text-[0.8125rem] text-foreground outline-none group-data-[collapsible=icon]:h-8! group-data-[collapsible=icon]:p-space-xsmall hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring aria-expanded:bg-accent pointer-coarse:h-12"
        >
          <Avatar size="sm">
            <AvatarFallback>{name.slice(0, 1).toUpperCase()}</AvatarFallback>
          </Avatar>
          <span className="min-w-0 flex-1 truncate font-medium">{name}</span>
          <Icon icon={MoreVerticalIcon} className="size-4 shrink-0" />
        </DropdownMenuTrigger>
        <DropdownMenuContent side="top" className="min-w-48">
          {data ? (
            <>
              <DropdownMenuGroup>
                <DropdownMenuLabel className="truncate">
                  {data.user.email}
                </DropdownMenuLabel>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
            </>
          ) : null}
          <DropdownMenuItem
            disabled={signOut.isPending}
            onClick={() => signOut.mutate({})}
          >
            <Icon icon={Logout01Icon} />
            Sign out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {signOut.error ? (
        <p role="alert" className="px-space-small text-sm text-error">
          {signOut.error.message}
        </p>
      ) : null}
    </div>
  )
}
