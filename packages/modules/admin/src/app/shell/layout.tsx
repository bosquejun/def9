import {
  FloatingAreaContext,
  ModuleIdContext,
  PageTitleContext,
} from "@def9/admin-kit/host"
import { SidebarInset, SidebarProvider } from "@def9/ui/components/sidebar"
import { TooltipProvider } from "@def9/ui/components/tooltip"
import { Outlet } from "@tanstack/react-router"
import { useState, type CSSProperties } from "react"

import { SearchProvider } from "../search/provider.tsx"
import { useShell } from "./context.ts"
import { AdminSidebar } from "./sidebar.tsx"
import { SiteHeader } from "./site-header.tsx"

const sizes = {
  "--sidebar-width": "14rem",
  "--sidebar-width-icon": "3rem",
} as CSSProperties

/** The part of the frame that scrolls, and that a keyboard can skip to. */
export const contentId = "content"

/** The sidebar saves this cookie when it's opened or closed. */
const startsOpen = () => !/(?:^|; )sidebar_state=false/.test(document.cookie)

/**
 * The frame of every admin page, from shadcn's dashboard-01 block. DESIGN.md
 * has its measurements. The top bar sits on the shell, and the rounded
 * workspace below it holds only the page, which is all that scrolls.
 */
export function AdminLayout() {
  // The open page's title, for the breadcrumbs and the browser tab.
  const { shellModule, modules } = useShell()
  const Shell = shellModule ? modules[shellModule]?.shell : undefined
  const [pageTitle, setPageTitle] = useState<string>()
  // Where pages float controls, such as the unsaved changes bar.
  const [floating, setFloating] = useState<HTMLElement | null>(null)
  return (
    <PageTitleContext value={setPageTitle}>
      <FloatingAreaContext value={floating}>
        <TooltipProvider>
          <SearchProvider>
            {Shell ? (
              // The layout links to its own module's pages, as a widget does.
              <ModuleIdContext value={shellModule}>
                <Shell>
                  <Outlet />
                </Shell>
              </ModuleIdContext>
            ) : (
              <SidebarProvider
                defaultOpen={startsOpen()}
                style={sizes}
                className="app-shell h-svh min-h-0 overflow-hidden"
              >
                <a
                  href={`#${contentId}`}
                  className="fixed top-space-small left-space-small z-50 -translate-y-16 rounded-sm bg-primary px-space-medium py-space-small text-sm font-medium text-primary-foreground focus-visible:translate-y-0"
                  onClick={(event) => {
                    event.preventDefault()
                    document.getElementById(contentId)?.focus()
                  }}
                >
                  Skip to content
                </a>
                <AdminSidebar />
                {/* Only a frame here: the workspace inside it has the surface. */}
                {/* The workspace starts level with the first menu item. */}
                <SidebarInset className="min-h-0 min-w-0 bg-transparent md:peer-data-[variant=inset]:mt-0 md:peer-data-[variant=inset]:rounded-none md:peer-data-[variant=inset]:shadow-none">
                  <SiteHeader pageTitle={pageTitle} />
                  <div className="workspace-inset relative flex min-h-0 flex-1 flex-col overflow-hidden border-t md:rounded-xl md:border">
                    <div
                      id={contentId}
                      data-scroll-restoration-id={contentId}
                      tabIndex={-1}
                      className="@container/main min-h-0 flex-1 overflow-auto p-space-xlarge outline-none"
                    >
                      <Outlet />
                    </div>
                    {/* Floating controls center on the workspace, not the window. */}
                    <div
                      ref={setFloating}
                      className="pointer-events-none absolute inset-x-0 bottom-space-xlarge z-20 flex justify-center px-space-large"
                    />
                  </div>
                </SidebarInset>
              </SidebarProvider>
            )}
          </SearchProvider>
        </TooltipProvider>
      </FloatingAreaContext>
    </PageTitleContext>
  )
}
