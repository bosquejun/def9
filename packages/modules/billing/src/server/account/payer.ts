import type { AuthUser, Tenant } from "@def9/core"
import type { Actor } from "@def9/core/server"

import { permissions } from "../../contract/permissions.ts"

/** Who a subscription belongs to, and what the caller may do with it. */
export type Payer = {
  id: string
  type: "user" | "organization"
  canManage: boolean
  /** The person who asks, for the name and email address of a new customer. */
  user: { id: string; name: string | null; email: string | null }
}

const text = (value: unknown) => (typeof value === "string" ? value : null)

/**
 * Organizations pay in an app that has them, and people do in one that
 * doesn't. Null for a program in an app without organizations, since it isn't
 * a person and can't have a plan of its own.
 */
export async function payerOf(caller: {
  tenant: Tenant | undefined
  authUser: AuthUser
  actor: Actor
  grantedPermissions: () => Promise<string[]>
}): Promise<Payer | null> {
  const { tenant, authUser, actor } = caller
  if (!tenant) throw new Error("Expected the operation to run in a tenant")
  const user = {
    id: authUser.id,
    name: text(authUser.name),
    email: text(authUser.email),
  }
  if (!tenant.implicit) {
    const granted = await caller.grantedPermissions()
    const canManage = granted.includes(
      `billing:${permissions.subscription.manage.name}`
    )
    return { id: tenant.id, type: "organization", canManage, user }
  }
  if (actor.kind !== "user") return null
  return { id: authUser.id, type: "user", canManage: true, user }
}
