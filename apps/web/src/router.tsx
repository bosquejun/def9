import { Def9Error } from "@def9/client"
import { Button } from "@def9/ui/components/button"
import { PageLoader, SplashLoader } from "@def9/ui/components/loader"
import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query"
import {
  createRootRouteWithContext,
  createRoute,
  createRouter,
  lazyRouteComponent,
  redirect,
  type ErrorComponentProps,
} from "@tanstack/react-router"
import { z } from "zod"

import { AccountPage } from "@/components/account-page.tsx"
import { memberships, session, signInProviders } from "@/lib/api.ts"
import { pageLeft, providerAnswer } from "@/lib/provider-page.ts"
import { AppLayout } from "@/routes/app-layout.tsx"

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

const rootRoute = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  pendingComponent: SplashLoader,
})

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
  // The form works without them, so a failure only leaves their buttons out.
  loader: ({ context }) => context.queryClient.prefetchQuery(signInProviders),
  component: lazyRouteComponent(
    () => import("@/routes/sign-in.tsx"),
    "SignInPage"
  ),
  pendingComponent: SplashLoader,
})

/** Where people come back to from Google or GitHub, which know this address. */
const providerReturnRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/sign-in/return",
  async beforeLoad({ context }) {
    const { state, code } = providerAnswer()
    // They canceled there, or opened this page by themselves.
    if (!state || !code) throw redirect({ to: "/sign-in", replace: true })
    await session.finishProviderSignIn(context.queryClient, { state, code })
    throw redirect({ href: pageLeft(), replace: true })
  },
  errorComponent: lazyRouteComponent(
    () => import("@/routes/sign-in-failed.tsx"),
    "SignInFailed"
  ),
  pendingComponent: SplashLoader,
})

const setupRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/setup",
  component: lazyRouteComponent(
    () => import("@/routes/setup.tsx"),
    "SetupPage"
  ),
  pendingComponent: SplashLoader,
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
  pendingComponent: SplashLoader,
})

const feedbackRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/",
  // Not awaited, so the page can show its own skeleton while it loads.
  loader: ({ context }) => {
    void context.queryClient.prefetchQuery(memberships)
  },
  component: lazyRouteComponent(
    () => import("@/routes/feedback.tsx"),
    "FeedbackPage"
  ),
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
    providerReturnRoute,
    setupRoute,
    appRoute.addChildren([feedbackRoute]),
  ]),
  context: { queryClient },
  defaultErrorComponent: PageError,
  defaultPendingComponent: PageLoader,
  defaultPendingMs: 300,
  // TanStack Query decides what is fresh, so the router always asks it.
  defaultPreloadStaleTime: 0,
})

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router
  }
}
