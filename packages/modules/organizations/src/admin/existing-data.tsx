import {
  ModuleLink,
  useModule,
  usePermission,
  useTenant,
} from "@def9/admin-kit"
import { defaultTenantId } from "@def9/core"
import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from "@def9/ui/components/alert"
import { Button, buttonVariants } from "@def9/ui/components/button"
import { EmptyState } from "@def9/ui/components/empty-state"
import { Icon } from "@def9/ui/components/icon"
import { Database01Icon } from "@hugeicons/core-free-icons"
import { useSuspenseQuery } from "@tanstack/react-query"
import type { ReactNode } from "react"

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
  const { open } = useTenant()
  if (!waiting) return null
  return (
    <Alert>
      <Icon icon={Database01Icon} />
      <AlertTitle>Existing data</AlertTitle>
      <AlertDescription>
        This app has data from before it had organizations. Adopt it to give it
        a name and an owner.
      </AlertDescription>
      <AlertAction className="flex flex-wrap gap-space-small">
        <Button variant="outline" onClick={() => open(defaultTenantId)}>
          Open
        </Button>
        <AdoptLink />
      </AlertAction>
    </Alert>
  )
}

/**
 * Shows an organization's settings, or how to adopt it while the open one is
 * the existing data. Until then it has no members to manage.
 */
export function OnceAdopted({ children }: { children: ReactNode }) {
  const { id } = useTenant()
  // Only staff can open it before that.
  const enter = usePermission(contract, permissions.organizations.enter)
  return id === defaultTenantId && enter ? (
    <WhileWaiting>{children}</WhileWaiting>
  ) : (
    children
  )
}

function WhileWaiting({ children }: { children: ReactNode }) {
  if (!useExistingData()) return children
  return (
    <EmptyState
      layout="page"
      icon={Database01Icon}
      heading={<h2>Nobody has adopted this data yet</h2>}
      actions={<AdoptLink />}
    >
      It’s from before this app had organizations. Adopt it to give it a name
      and an owner, who can then invite others.
    </EmptyState>
  )
}
