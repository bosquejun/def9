import type { AuthUser } from "@def9/core"
import type { UserAccess } from "@def9/core/server"

/** Whether the caller is a program, such as one using an API key. */
export function isService(user: AuthUser) {
  return user.principal === "service"
}

/** Whether the caller may give these roles to someone, or take them away. */
export type CanGrantRoles = (roles: readonly string[]) => Promise<boolean>

/** What someone may do now, app-wide or with their roles in an organization. */
export type AccessOf = (
  userId: string,
  organization?: { id: string; roles: string[] }
) => UserAccess

/** What the auth provider says about a person, kept with their membership. */
export function profileOf(user: AuthUser) {
  const text = (value: unknown) =>
    typeof value === "string" && value.length ? value : null
  return { email: text(user.email), name: text(user.name) }
}
