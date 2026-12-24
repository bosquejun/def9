import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@def9/ui/components/breadcrumb"
import { Separator } from "@def9/ui/components/separator"
import { SidebarTrigger } from "@def9/ui/components/sidebar"
import { Link } from "@tanstack/react-router"

import { useEffect } from "react"

import { useNavigation } from "../navigation/navigation.ts"
import { useShell } from "./context.ts"
import { HeaderSearch } from "../search/provider.tsx"
import { TopBarWidgets } from "../modules/widgets.tsx"

/**
 * The bar above the workspace: where the page is, and search. Its
 * breadcrumbs line up with the page's own left edge, and end with the page's
 * own title below a nav item's page, or where no nav item leads. Modules add
 * widgets after the breadcrumbs (topbar.start) and before the search button (topbar.end).
 */
export function SiteHeader({ pageTitle }: { pageTitle?: string }) {
  const { title } = useShell()
  const { home, current, isExact } = useNavigation()
  // A page below a nav item's own, such as a record or /new, adds its title.
  const below = current && current !== home && !isExact ? pageTitle : undefined
  // A page that no nav item leads to still has its own title.
  const page =
    below ?? (current ? current !== home && current.label : pageTitle)
  useEffect(() => {
    document.title = page ? `${page} · ${title}` : title
  }, [page, title])

  return (
    <header className="flex h-11 shrink-0 items-center gap-space-xsmall px-space-large md:pr-space-small md:pl-space-xlarge">
      {/* The sidebar has its own button, except on a phone, where it's hidden. */}
      <SidebarTrigger
        aria-label="Open menu"
        className="-ml-space-xsmall md:hidden"
      />
      <Separator
        orientation="vertical"
        className="mx-space-small h-4 md:hidden data-vertical:self-auto"
      />
      <Breadcrumb className="min-w-0">
        <BreadcrumbList className="flex-nowrap">
          <BreadcrumbItem className="shrink-0">
            {current === home ? (
              <BreadcrumbPage>{home.label}</BreadcrumbPage>
            ) : (
              <BreadcrumbLink render={<Link to={home.to} />}>
                {home.label}
              </BreadcrumbLink>
            )}
          </BreadcrumbItem>
          {current && current !== home ? (
            <>
              <BreadcrumbSeparator />
              <BreadcrumbItem className="shrink-0">
                {isExact ? (
                  <BreadcrumbPage>{current.label}</BreadcrumbPage>
                ) : (
                  <BreadcrumbLink render={<Link to={current.to} />}>
                    {current.label}
                  </BreadcrumbLink>
                )}
              </BreadcrumbItem>
              {below ? (
                <>
                  <BreadcrumbSeparator />
                  <BreadcrumbItem className="min-w-0">
                    <BreadcrumbPage className="truncate">
                      {below}
                    </BreadcrumbPage>
                  </BreadcrumbItem>
                </>
              ) : null}
            </>
          ) : null}
          {!current && pageTitle ? (
            <>
              <BreadcrumbSeparator />
              <BreadcrumbItem className="min-w-0">
                <BreadcrumbPage className="truncate">
                  {pageTitle}
                </BreadcrumbPage>
              </BreadcrumbItem>
            </>
          ) : null}
        </BreadcrumbList>
      </Breadcrumb>
      <TopBarWidgets slot="topbar.start" className="ml-space-small" />
      <div className="flex-1" />
      <TopBarWidgets slot="topbar.end" />
      <HeaderSearch />
    </header>
  )
}
