import type { AuthUser } from "@def9/core"

/**
 * Whether the caller is a program, such as one using an API key. Services have
 * no account, so operations on accounts and keys answer SIGN_IN_REQUIRED.
 */
export function isService(authUser: AuthUser) {
  return authUser.principal === "service"
}
