import { ModuleLink, useModule } from "@def9/admin-kit"
import { buttonVariants } from "@def9/ui/components/button"
import { Icon } from "@def9/ui/components/icon"
import { Alert02Icon } from "@hugeicons/core-free-icons"
import { useSuspenseQuery } from "@tanstack/react-query"

import { contract } from "../../contract.ts"

/** In the top bar of every page, while the organization owes something. */
export function PaymentDue() {
  const { q } = useModule(contract)
  const { data } = useSuspenseQuery(q.getAccount.queryOptions({}))
  if (!data.payment) return null
  return (
    <ModuleLink
      to="/"
      area="settings"
      // The page it links to says so itself.
      className={buttonVariants({
        variant: "ghost",
        size: "sm",
        className: "data-[status=active]:hidden",
      })}
    >
      <Icon
        icon={Alert02Icon}
        data-icon="inline-start"
        className="text-warning"
      />
      Payment due
    </ModuleLink>
  )
}
