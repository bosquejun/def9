import type { AuthUser } from "def9"

/** Whether the caller is a program, such as one using an API key. */
export function isService(user: AuthUser) {
  return user.principal === "service"
}

/** What the auth provider says about a person, kept with their membership. */
export function profileOf(user: AuthUser) {
  const text = (value: unknown) =>
    typeof value === "string" && value.length ? value : null
  return { email: text(user.email), name: text(user.name) }
}
