import { Def9Error } from "@def9/client"
import { Button } from "@def9/ui/components/button"
import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query"
import {
  createRootRouteWithContext,
  createRoute,
  createRouter,
  redirect,
  type ErrorComponentProps,
} from "@tanstack/react-router"
import { z } from "zod"

import { AccountPage } from "@/components/account-page.tsx"
import { session } from "@/lib/api.ts"
import { AppLayout } from "@/routes/app-layout.tsx"
import { feedbackList, FeedbackPage } from "@/routes/feedback.tsx"
import { SetupPage } from "@/routes/setup.tsx"
import { SignInPage } from "@/routes/sign-in.tsx"

/** Shown when a page can't load its data, such as while the API is down. */
function PageError({ error, reset }: ErrorComponentProps) {
  return (
    <AccountPage
      title="This page didn’t load"
      description={
        <span role="alert">
          {error instanceof Def9Error
            ? error.message
            : "Something unexpected went wrong."}
        </span>
      }
    >
      <Button
        size="lg"
        className="justify-self-start"
        onClick={() => {
          reset()
          void router.invalidate()
        }}
      >
        Try again
      </Button>
    </AccountPage>
  )
}

/** Shown while the first request is on its way, instead of an empty window. */
function PagePending() {
  return (
    <main className="app-shell grid min-h-svh place-content-center">
      <p role="status" className="text-sm text-muted-foreground">
        Loading…
      </p>
    </main>
  )
}

const rootRoute = createRootRouteWithContext<{ queryClient: QueryClient }>()()

/** A path in this app. Another site's URL would make the sign-in link a trap. */
const localPath = z
  .string()
  .regex(/^\/(?![/\\])/)
  .optional()
  .catch(undefined)

const signInRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/sign-in",
  validateSearch: z.object({ redirect: localPath }),
  component: SignInPage,
})

const setupRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/setup",
  component: SetupPage,
})

/** Sends a visitor to sign in first, and back afterwards. */
const appRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: "app",
  async beforeLoad({ context, location }) {
    const current = await context.queryClient.ensureQueryData(
      session.queryOptions()
    )
    if (!current) {
      throw redirect({
        to: "/sign-in",
        search: location.href === "/" ? {} : { redirect: location.href },
      })
    }
  },
  component: AppLayout,
})

const feedbackRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/",
  loader: ({ context }) =>
    context.queryClient.ensureInfiniteQueryData(feedbackList),
  component: FeedbackPage,
})

/** The session expired, or was ended on another device. */
async function leaveIfSignedOut(error: unknown) {
  if (error instanceof Def9Error && error.code === "UNAUTHENTICATED") {
    await session.expire(queryClient)
    await router.invalidate()
  }
}

export const queryClient = new QueryClient({
  queryCache: new QueryCache({ onError: leaveIfSignedOut }),
  mutationCache: new MutationCache({ onError: leaveIfSignedOut }),
})

export const router = createRouter({
  routeTree: rootRoute.addChildren([
    signInRoute,
    setupRoute,
    appRoute.addChildren([feedbackRoute]),
  ]),
  context: { queryClient },
  defaultErrorComponent: PageError,
  defaultPendingComponent: PagePending,
  defaultPendingMs: 300,
  // TanStack Query decides what is fresh, so the router always asks it.
  defaultPreloadStaleTime: 0,
})

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router
  }
}
