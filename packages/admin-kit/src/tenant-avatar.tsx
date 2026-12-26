import { Avatar, AvatarFallback, AvatarImage } from "@def9/ui/components/avatar"
import { Icon } from "@def9/ui/components/icon"
import { cn } from "@def9/ui/lib/utils"
import { Building06Icon } from "@hugeicons/core-free-icons"

import { initials } from "./initials.ts"

/**
 * A tenant's logo, or its initials. Its corners tell it apart from a person.
 * The logo sits on white, as one with a clear background may be dark. Put the
 * tenant's name near it, because screen readers skip it.
 */
export function TenantAvatar({
  name,
  logo,
  size,
}: {
  name: string
  logo: string | null | undefined
  /** With "xl" it stands at the top of a page, where a logo would. */
  size?: "sm" | "lg" | "xl"
}) {
  const large = size === "xl"
  return (
    <Avatar
      size={large ? undefined : size}
      className={cn("rounded-sm after:rounded-sm", large && "size-14")}
    >
      {logo ? (
        <AvatarImage
          src={logo}
          alt=""
          className="rounded-sm bg-primary-foreground"
        />
      ) : null}
      <AvatarFallback
        // Only for a logo that can't be shown, or it would flash before each.
        delay={logo ? 500 : 0}
        aria-hidden="true"
        className={cn(
          "rounded-sm text-xs font-medium",
          large && "text-xl font-semibold"
        )}
      >
        {name.trim() ? (
          initials(name)
        ) : (
          <Icon icon={Building06Icon} className="size-4" />
        )}
      </AvatarFallback>
    </Avatar>
  )
}
