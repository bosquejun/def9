import { createSessionOptions } from "@def9/auth/client"
import { contract as auth } from "@def9/auth/contract"
import { createClient } from "@def9/client"
import { createQueryOptions } from "@def9/client/query"
import { contract as feedback } from "@def9/sample/feedback/contract"

/** Calls the sample app, which Vite's proxy serves from this page's origin. */
export const api = createClient({ modules: { auth, feedback } })

/** TanStack Query options for every operation. */
export const q = createQueryOptions(api)

/** Options for the signed-in user, and for signing in and out. */
export const session = createSessionOptions(q.auth)

export const feedbackList = q.feedback.listTopFeedbacks.infiniteQueryOptions({
  limit: 10,
})
