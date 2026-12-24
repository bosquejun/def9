import { cn } from "@def9/ui/lib/utils"
import { Icon } from "@def9/ui/components/icon"
import { SkeletonGroup, SkeletonText } from "@def9/ui/components/skeleton"
import { ArrowLeft01Icon } from "@hugeicons/core-free-icons"
import { useContext, useEffect, type ReactNode } from "react"

import { PageTitleContext } from "./context.ts"
import { ModuleLink } from "./navigation.tsx"

/** Where a page's back link goes: one of the module's pages, and its name. */
type Back = { to: string; params?: Record<string, string>; label: string }

type PageProps = {
  title: string
  description?: ReactNode
  /** Buttons beside the title. */
  actions?: ReactNode
  /**
   * A link above the title to the page this one sits under, such as the list
   * a record or a `/new` page belongs to: `{ to: "/roles", label: "Roles" }`.
   */
  back?: Back
  children: ReactNode
} & (
  | {
      /**
       * A page is 64rem wide and centered by default, so what's at both ends
       * of a row stays close. `narrow` keeps it to a reading width, for
       * forms, settings and text. `full` fills the workspace: use it only for
       * content that doesn't fit otherwise, such as a table with many columns.
       */
      width?: "default" | "narrow" | "full"
      aside?: never
    }
  | {
      /**
       * A second column at the right, for properties, status or related
       * records. It stays in view while the main column scrolls, and moves
       * below it when the page is narrow.
       */
      aside: ReactNode
      width?: "default" | "full"
    }
)

/**
 * An admin page: its title and description, then the content. One column by
 * default, two with `aside`. For tabs, put `PageTabs` in it. A page below a
 * nav item's own, such as /$id or /new, passes `back` for a link above its
 * title, and its title also ends the breadcrumbs.
 */
export function AdminPage(props: PageProps) {
  return <PageFrame {...props} />
}

/**
 * An `AdminPage` whose data is on its way, for the `fallback` of the
 * `Suspense` around it. Pass what the page will pass, with skeletons where the
 * data goes, so nothing moves when it arrives. Leave `title` out when it's
 * part of the data, such as a record's name.
 */
export function AdminPageSkeleton({
  label = "Loading…",
  title,
  actions,
  aside,
  children,
  ...page
}: {
  /** Tells screen readers what is loading, such as "Loading members…". */
  label?: string
  title?: string
  description?: ReactNode
  actions?: ReactNode
  back?: Back
  width?: "default" | "narrow" | "full"
  aside?: ReactNode
  children: ReactNode
}) {
  return (
    <PageFrame
      {...page}
      title={title}
      actions={actions ? <Hidden>{actions}</Hidden> : null}
      aside={aside === undefined ? undefined : <Hidden>{aside}</Hidden>}
    >
      <SkeletonGroup label={label}>{children}</SkeletonGroup>
    </PageFrame>
  )
}

/** More shapes of a page that already says it's loading. */
function Hidden({ children }: { children: ReactNode }) {
  return (
    <div aria-hidden="true" inert className="contents">
      {children}
    </div>
  )
}

type FrameProps = {
  /** Unknown while the record it names loads. */
  title: string | undefined
  description?: ReactNode
  actions?: ReactNode
  back?: Back
  width?: "default" | "narrow" | "full"
  aside?: ReactNode
  children: ReactNode
}

function PageFrame({
  title,
  description,
  actions,
  back,
  width = "default",
  aside,
  children,
}: FrameProps) {
  const report = useContext(PageTitleContext)
  useEffect(() => {
    report?.(title)
    return () => report?.(undefined)
  }, [report, title])

  return (
    <div
      data-slot="admin-page"
      data-width={width}
      className={cn(
        "mx-auto grid w-full gap-space-large",
        width === "default" && "max-w-5xl",
        width === "narrow" && "max-w-3xl",
        // An empty state for the whole page takes the height that's left.
        "has-[>[data-slot=empty-state][data-layout=page]]:flex has-[>[data-slot=empty-state][data-layout=page]]:min-h-full has-[>[data-slot=empty-state][data-layout=page]]:flex-col"
      )}
    >
      <PageHeader
        title={title}
        description={description}
        actions={actions}
        back={back}
      />
      {aside === undefined ? (
        children
      ) : (
        <div className="grid items-start gap-space-xlarge @3xl/main:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="grid min-w-0 gap-space-large">{children}</div>
          <aside className="grid min-w-0 gap-space-large @3xl/main:sticky @3xl/main:top-space-xlarge">
            {aside}
          </aside>
        </div>
      )}
    </div>
  )
}

function PageHeader({
  title,
  description,
  actions,
  back,
}: Pick<FrameProps, "title" | "description" | "actions" | "back">) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-space-medium">
      <div className="grid min-w-0 gap-space-xsmall">
        {back ? (
          <ModuleLink
            to={back.to}
            params={back.params}
            className="mb-space-small -ml-space-xsmall flex w-fit items-center gap-space-xsmall rounded-sm px-space-xsmall text-sm text-muted-foreground transition-colors duration-100 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <Icon icon={ArrowLeft01Icon} className="size-4" />
            {back.label}
          </ModuleLink>
        ) : null}
        {title === undefined ? (
          <div className="text-2xl">
            <SkeletonText className="w-56" />
          </div>
        ) : (
          <h1 className="text-2xl font-semibold tracking-tight wrap-anywhere">
            {title}
          </h1>
        )}
        {description ? (
          <p className="max-w-prose text-sm text-pretty text-muted-foreground">
            {description}
          </p>
        ) : null}
      </div>
      {actions}
    </header>
  )
}
