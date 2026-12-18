import {
  modulePath,
  settingsPath,
  type ModuleAdmin,
  type Load,
  type ModuleArea,
} from "@def9/admin-kit/host"
import {
  createRootRoute,
  createRoute,
  createRouter,
  Link,
  redirect,
  useLocation,
} from "@tanstack/react-router"

import { Gate } from "./access/gate.tsx"
import { Home } from "./pages/home.tsx"
import { ContentSkeleton, Message } from "./shell/messages.tsx"
import { contentId } from "./shell/layout.tsx"
import { loadedComponent, ModuleView } from "./modules/module-view.tsx"
import { appearance, settingsHome } from "./navigation/navigation.ts"
import { Appearance } from "./pages/appearance.tsx"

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
  const root = createRootRoute({ component: Gate, notFoundComponent: NotFound })
  const home = createRoute({
    getParentRoute: () => root,
    path: "/",
    component: Home,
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
        return (
          <ModuleView
            key={pathname}
            id={id}
            area={area}
            fallback={<ContentSkeleton part="page" />}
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
    component: Appearance,
  })
  return createRouter({
    basepath: path,
    routeTree: root.addChildren([home, settings, appearancePage, ...pages]),
    defaultPreload: "intent",
    // Only the page area scrolls, so a new page has to start at its top.
    scrollRestoration: true,
    scrollToTopSelectors: [`#${contentId}`],
  })
}
