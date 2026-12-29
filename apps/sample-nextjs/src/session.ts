import auth from "@def9/auth"
import { Def9Error } from "@def9/core"
import { redirect } from "next/navigation"

import { def9 } from "./def9.ts"

/** Who is signed in, or nothing. Asking twice on one page runs it once. */
export async function getSession() {
  try {
    const { data } = await def9.api(auth).getSession()
    return data
  } catch (error) {
    if (error instanceof Def9Error && error.kind === "unauthenticated") return
    throw error
  }
}

/**
 * Sends people without a session to the sign-in page. It's only for a friendly
 * page: every operation checks access itself.
 */
export async function requireSession() {
  return (await getSession()) ?? redirect("/sign-in")
}
