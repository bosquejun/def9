import {
  modulePath,
  settingsPath,
  type ModuleAdmin,
  type Load,
  type ModuleArea,
} from "@def9/admin-kit/host"
import { PageLoader, SplashLoader } from "@def9/ui/components/loader"
import {
  createRootRoute,
  createRoute,
  createRouter,
  lazyRouteComponent,
  Link,
  redirect,
  useLocation,
} from "@tanstack/react-router"

import { Gate } from "./access/gate.tsx"
import { Message } from "./shell/messages.tsx"
import { contentId } from "./shell/layout.tsx"
import { loadedComponent, ModuleView } from "./modules/module-view.tsx"
import {
  appearance,
  settingsHome,
  pageRule,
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

/** Puts every module's pages under its ID, such as /admin/feedback. */
export function createAdminRouter({
  path,
  modules,
}: {
  path: string
  modules: Record<string, ModuleAdmin>
}) {
  const root = createRootRoute({
    component: Gate,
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
        const module = modules[id]
        const rule = pageRule(
          area === "settings" ? module.settings.nav : module.nav,
          page
        )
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
  return createRouter({
    basepath: path,
    routeTree: root.addChildren([home, settings, appearancePage, ...pages]),
    defaultPreload: "intent",
    defaultPendingComponent: PageLoader,
    // Only the page area scrolls, so a new page has to start at its top.
    scrollRestoration: true,
    scrollToTopSelectors: [`#${contentId}`],
  })
}
