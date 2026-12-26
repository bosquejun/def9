import {
  modulePath,
  settingsPath,
  type ModuleAdmin,
  type Load,
  type ModuleArea,
} from "@def9/admin-kit/host"
import { useTenant } from "@def9/admin-kit"
import { buttonVariants } from "@def9/ui/components/button"
import { PageLoader, SplashLoader } from "@def9/ui/components/loader"
import {
  createRootRoute,
  createRoute,
  createRouter,
  lazyRouteComponent,
  Link,
  Outlet,
  redirect,
  useLocation,
  useMatches,
} from "@tanstack/react-router"

import { AccountPage, Gate } from "./access/gate.tsx"
import { Message } from "./shell/messages.tsx"
import { contentId } from "./shell/layout.tsx"
import { loadedComponent, ModuleView } from "./modules/module-view.tsx"
import { parseSearch, stringifySearch } from "./navigation/address.ts"
import {
  appearance,
  settingsHome,
  pageRule,
  usageData,
  useDecidesUsage,
  useOnPlatform,
  useVisible,
} from "./navigation/navigation.ts"

function NotFound() {
  return (
    <Message title="Page not found">
      <Link
        to="/"
        className="text-sm text-blueprint-hover underline-offset-4 hover:underline"
      >
        Go to Home
      </Link>
    </Message>
  )
}

/** In place of a page about the platform, when a tenant is open. */
function OnPlatform() {
  const { home, brand } = useTenant()
  const { pathname } = useLocation()
  return (
    <Message title="This page is on the platform">
      <p className="text-sm text-pretty text-muted-foreground">
        It covers the whole app, so it isn’t part of{" "}
        {brand?.name ?? "what’s open"}.
      </p>
      <a
        href={home + pathname}
        className={buttonVariants({ variant: "outline" })}
      >
        Open on the platform
      </a>
    </Message>
  )
}

/** Puts every module's pages under its ID, such as /admin/feedback. */
export function createAdminRouter({
  path,
  modules,
}: {
  path: string
  modules: Record<string, ModuleAdmin>
}) {
  /** The pages that open before anyone has signed in. */
  const openToAll = new Set<string>()
  const root = createRootRoute({
    component: function Root() {
      const open = useMatches({
        select: (matches) =>
          matches.some(({ routeId }) => openToAll.has(routeId)),
      })
      return open ? <Outlet /> : <Gate />
    },
    notFoundComponent: NotFound,
    pendingComponent: SplashLoader,
  })
  const home = createRoute({
    getParentRoute: () => root,
    path: "/",
    component: lazyRouteComponent(() => import("./pages/home.tsx"), "Home"),
  })
  const pageRoute = (
    id: string,
    area: ModuleArea,
    page: string,
    load: Load
  ) => {
    const Page = loadedComponent(load)
    return createRoute({
      getParentRoute: () => root,
      path: area === "settings" ? settingsPath(id, page) : modulePath(id, page),
      component: function ModulePage() {
        // Another record starts afresh, without the last one's error.
        const { pathname } = useLocation()
        const visible = useVisible()
        const onPlatform = useOnPlatform()
        const module = modules[id]
        const rule = pageRule(
          area === "settings" ? module.settings.nav : module.nav,
          page
        )
        if (onPlatform(id, module, rule)) return <OnPlatform />
        if (!visible(id, module, rule))
          return (
            <Message title="Page unavailable">
              <Link to="/">Go to Home</Link>
            </Message>
          )
        return (
          <ModuleView
            key={pathname}
            id={id}
            area={area}
            fallback={<PageLoader />}
          >
            <Page />
          </ModuleView>
        )
      },
    })
  }
  const pages = Object.entries(modules).flatMap(([id, { pages, settings }]) => [
    ...Object.entries(pages).map(([page, load]) =>
      pageRoute(id, "pages", page, load)
    ),
    ...Object.entries(settings.pages).map(([page, load]) =>
      pageRoute(id, "settings", page, load)
    ),
  ])
  const accountPages = Object.entries(modules).flatMap(([id, { account }]) =>
    Object.entries(account?.pages ?? {}).map(([page, load]) => {
      const route = createRoute({
        getParentRoute: () => root,
        path: modulePath(id, page),
        component: () => <AccountPage id={id} load={load} />,
      })
      openToAll.add(modulePath(id, page))
      return route
    })
  )
  // Settings has no page of its own: it opens the first one.
  const settings = createRoute({
    getParentRoute: () => root,
    path: settingsHome.to,
    beforeLoad: () => {
      throw redirect({ to: appearance.to, replace: true })
    },
  })
  const appearancePage = createRoute({
    getParentRoute: () => root,
    path: appearance.to,
    component: lazyRouteComponent(
      () => import("./pages/appearance.tsx"),
      "Appearance"
    ),
  })
  const UsagePage = lazyRouteComponent(
    () => import("./pages/usage.tsx"),
    "UsageData"
  )
  const usagePage = createRoute({
    getParentRoute: () => root,
    path: usageData.to,
    component: function UsageRoute() {
      const { id: tenant } = useTenant()
      const decides = useDecidesUsage()
      if (decides && tenant !== null) return <OnPlatform />
      return decides ? (
        <ModuleView id="admin" area="settings" fallback={<PageLoader />}>
          <UsagePage />
        </ModuleView>
      ) : (
        <NotFound />
      )
    },
  })
  return createRouter({
    basepath: path,
    parseSearch,
    stringifySearch,
    routeTree: root.addChildren([
      home,
      settings,
      appearancePage,
      usagePage,
      ...accountPages,
      ...pages,
    ]),
    defaultPreload: "intent",
    defaultPendingComponent: PageLoader,
    // Only the page area scrolls, so a new page has to start at its top.
    scrollRestoration: true,
    scrollToTopSelectors: [`#${contentId}`],
  })
}
