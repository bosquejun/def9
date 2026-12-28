import { ModuleLink, useModule, usePermission } from "@def9/admin-kit"
import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from "@def9/ui/components/alert"
import { buttonVariants } from "@def9/ui/components/button"
import { Icon } from "@def9/ui/components/icon"
import { Database01Icon } from "@hugeicons/core-free-icons"
import { useSuspenseQuery } from "@tanstack/react-query"

import { contract, permissions } from "../contract.ts"

/** Whether the app has data from before organizations that nobody has adopted. */
export function useExistingData() {
  const { q } = useModule(contract)
  return useSuspenseQuery(q.getExistingData.queryOptions({})).data.waiting
}

/** The way to give the existing data a name and an owner. */
function AdoptLink() {
  const adopt = usePermission(contract, permissions.organizations.adopt)
  return adopt ? (
    <ModuleLink to="/adopt" area="pages" className={buttonVariants()}>
      Adopt
    </ModuleLink>
  ) : null
}

/** Above the list of every organization, while there is existing data. */
export function ExistingDataNotice() {
  const waiting = useExistingData()
  if (!waiting) return null
  return (
    <Alert>
      <Icon icon={Database01Icon} />
      <AlertTitle>Existing data</AlertTitle>
      <AlertDescription>
        This app has data from before it had organizations. Adopt it to give it
        a name and an owner.
      </AlertDescription>
      <AlertAction>
        <AdoptLink />
      </AlertAction>
    </Alert>
  )
}
