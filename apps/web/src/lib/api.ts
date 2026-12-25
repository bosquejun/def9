import { createSessionOptions } from "@def9/auth/client"
import { contract as auth } from "@def9/auth/contract"
import { createClient } from "@def9/client"
import { createQueryOptions } from "@def9/client/query"
import { contract as organizations } from "@def9/organizations/contract"
import { contract as feedback } from "@def9/feedback/contract"

/** Calls the sample app, which Vite's proxy serves from this page's origin. */
export const api = createClient({ modules: { auth, organizations } })

/** TanStack Query options for every operation. */
export const q = createQueryOptions(api)

/** Options for the signed-in user, and for signing in and out. */
export const session = createSessionOptions(q.auth)

/** Where people can sign in from besides the form, such as Google. */
export const signInProviders = q.auth.listSignInProviders.queryOptions()

export const memberships = q.organizations.listOrganizations.queryOptions()

/** Bind reads and writes to the same board for its entire lifetime. */
export function board(tenant: string) {
  const api = createClient({ modules: { feedback }, tenant })
  const queries = createQueryOptions(api).feedback
  return {
    create: queries.createFeedback.mutationOptions(),
    input: api.feedback.createFeedback.definition.input,
    list: queries.listTopFeedbacks.infiniteQueryOptions({ limit: 10 }),
  }
}
