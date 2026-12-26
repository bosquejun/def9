import type { TenantSwitcherProps } from "@def9/admin-kit"
import type { Load } from "@def9/admin-kit/host"
import { LogoMark, LogoWordmark } from "@def9/ui/components/logo"
import { Icon } from "@def9/ui/components/icon"
import { cn } from "@def9/ui/lib/utils"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarTrigger,
  useSidebar,
} from "@def9/ui/components/sidebar"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@def9/ui/components/tooltip"
import {
  ArrowLeft01Icon,
  PackageIcon,
  Settings01Icon,
  SidebarLeftIcon,
} from "@hugeicons/core-free-icons"
import { Link, useLocation } from "@tanstack/react-router"
import { useEffect, useId, useState, type ReactNode } from "react"

import { Skeleton } from "@def9/ui/components/skeleton"

import { TopBarWidgets } from "../modules/widgets.tsx"
import { Brand } from "./brand.tsx"
import { AccountMenu } from "../access/gate.tsx"
import { loadedComponent, ModuleView } from "../modules/module-view.tsx"
import { groupNavItems } from "../navigation/groups.ts"
import {
  settingsHome,
  useNavigation,
  type Area,
  type NavItem,
} from "../navigation/navigation.ts"
import { useShell } from "./context.ts"

/** The app page settings was opened from, so Back returns to it. */
let lastAppPage = "/"

/** How the sidebar arrived at its area: into settings, back out, or not moved. */
type Motion = "forward" | "back" | "none"

/**
 * Settings slides in from the right, like a level below the app, and the app
 * slides back in from the left. The first page shown doesn't move.
 */
const motionClass: Record<Motion, string> = {
  forward:
    "animate-in duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] fade-in slide-in-from-right-3",
  back: "animate-in duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] fade-in slide-in-from-left-3",
  none: "",
}

function useAreaMotion(area: Area): Motion {
  const [seen, setSeen] = useState<{ area: Area; motion: Motion }>({
    area,
    motion: "none",
  })
  if (seen.area === area) return seen.motion
  const next = {
    area,
    motion: area === "settings" ? ("forward" as const) : ("back" as const),
  }
  setSeen(next)
  return next.motion
}

/**
 * The sidebar of the app, or of the settings while one of its pages is open.
 * Settings is in the footer, above the account. The logo is at the top, but
 * the tenant switcher takes its place in an app with tenants, and Back does in
 * settings.
 */
export function AdminSidebar() {
  const { tenants } = useShell()
  const { area, items, current } = useNavigation()
  const { pathname } = useLocation()
  const { state, isMobile, setOpenMobile } = useSidebar()
  const motion = useAreaMotion(area)
  useEffect(() => {
    if (area === "app") lastAppPage = pathname
  }, [area, pathname])
  useEffect(() => {
    // On a phone it covers the page, which a menu inside it can also open.
    setOpenMobile(false)
  }, [pathname, setOpenMobile])

  const inSettings = area === "settings"
  const collapsed = state === "collapsed" && !isMobile
  const back: NavItem = {
    to: lastAppPage,
    label: "Back",
    icon: ArrowLeft01Icon,
  }

  return (
    <Sidebar variant="inset" collapsible="icon">
      {/* Keyed by area, so each switch plays its slide once. */}
      <div
        key={area}
        className={cn("flex min-h-0 flex-1 flex-col", motionClass[motion])}
      >
        {inSettings ? (
          <SettingsHeader back={back} />
        ) : tenants ? (
          <TenantHeader id={tenants.id} switcher={tenants.switcher} />
        ) : (
          <SidebarBrand />
        )}
        {!collapsed && <TopBarWidgets slot="sidebar.header" />}
        <SidebarContent>
          <nav
            aria-label={inSettings ? "Settings" : "Admin"}
            className="flex flex-col"
          >
            {/* Collapsed, the header only has room to open the sidebar. */}
            {inSettings && collapsed ? (
              <SidebarGroup className="pb-0">
                <SidebarMenu>
                  <NavLink item={back} />
                </SidebarMenu>
              </SidebarGroup>
            ) : null}
            {groupNavItems(items).map(({ label, items }) => (
              <NavGroup key={label ?? ""} label={label}>
                {items.map((item) => (
                  <NavLink
                    key={item.to}
                    item={item}
                    active={item === current}
                  />
                ))}
              </NavGroup>
            ))}
          </nav>
        </SidebarContent>
      </div>
      <SidebarFooter>
        {!collapsed && <TopBarWidgets slot="sidebar.footer" />}
        {inSettings ? null : (
          <SidebarMenu className={motionClass[motion]}>
            <NavLink
              item={{ ...settingsHome, icon: Settings01Icon }}
              active={false}
            />
          </SidebarMenu>
        )}
        <AccountMenu />
      </SidebarFooter>
    </Sidebar>
  )
}

/**
 * A run of links. A labelled one names its links for screen readers too.
 * Collapsed to icons, the label folds away and the groups keep their gap.
 */
function NavGroup({
  label,
  children,
}: {
  label: string | undefined
  children: ReactNode
}) {
  const id = useId()
  return (
    <SidebarGroup
      role={label ? "group" : undefined}
      aria-labelledby={label ? id : undefined}
    >
      {label ? <SidebarGroupLabel id={id}>{label}</SidebarGroupLabel> : null}
      <SidebarGroupContent>
        <SidebarMenu>{children}</SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  )
}

function NavLink({
  item,
  active = false,
}: {
  item: NavItem
  active?: boolean
}) {
  const { setOpenMobile } = useSidebar()
  const { to, label, icon = PackageIcon } = item
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        tooltip={label}
        isActive={active}
        render={
          <Link
            to={to}
            activeOptions={{ exact: true }}
            // On a small screen the sidebar covers the page, so it closes.
            onClick={() => setOpenMobile(false)}
          />
        }
      >
        <Icon icon={icon} />
        <span>{label}</span>
      </SidebarMenuButton>
    </SidebarMenuItem>
  )
}

/** Back to the app on the left, the button that collapses the sidebar at the right. */
function SettingsHeader({ back }: { back: NavItem }) {
  const { state, isMobile } = useSidebar()
  if (state === "collapsed" && !isMobile) return <OpenSidebar />

  return (
    <SidebarHeader className="h-11 flex-row items-center justify-between gap-space-xsmall py-0">
      <SidebarMenu className="min-w-0 flex-1">
        <NavLink item={back} />
      </SidebarMenu>
      <CloseSidebar />
    </SidebarHeader>
  )
}

/**
 * The logo, linking Home, with the button that collapses the sidebar at its
 * right. Collapsed, only the mark shows, and it becomes the button that opens
 * the sidebar again when pointed at or focused.
 */
function SidebarBrand() {
  const { title } = useShell()
  const { state, isMobile, setOpenMobile } = useSidebar()

  if (state === "collapsed" && !isMobile) {
    return (
      <OpenSidebar>
        <Brand className="col-start-1 row-start-1 h-6 group-hover/brand:invisible group-focus-visible/brand:invisible">
          <LogoMark className="col-start-1 row-start-1 h-6 group-hover/brand:invisible group-focus-visible/brand:invisible" />
        </Brand>
      </OpenSidebar>
    )
  }

  return (
    <SidebarHeader className="h-11 flex-row items-center justify-between gap-space-small py-0 pl-space-small md:pl-space-xsmall">
      <Link
        to="/"
        aria-label={title}
        onClick={() => setOpenMobile(false)}
        className="rounded-sm ring-sidebar-ring outline-hidden focus-visible:ring-2"
      >
        {/* The link's label names the app, so the image adds nothing to read. */}
        <Brand className="h-8">
          <LogoWordmark className="h-8" />
        </Brand>
      </Link>
      <CloseSidebar />
    </SidebarHeader>
  )
}

/**
 * The switcher of the module that provides tenants, which shows the open one
 * and opens others, with the button that collapses the sidebar at its right.
 * Collapsed, the button that opens the sidebar is above it.
 */
function TenantHeader({
  id,
  switcher,
}: {
  id: string
  switcher: Load<TenantSwitcherProps>
}) {
  const { state, isMobile } = useSidebar()
  const collapsed = state === "collapsed" && !isMobile
  const Switcher = loadedComponent(switcher)
  return (
    <>
      {collapsed ? <OpenSidebar /> : null}
      <SidebarHeader
        className={
          collapsed
            ? "pt-0"
            : "min-h-11 flex-row items-center gap-space-xsmall py-0"
        }
      >
        <div className="min-w-0 flex-1">
          <ModuleView
            id={id}
            part="section"
            fallback={
              <Skeleton
                className={cn(
                  "w-full",
                  collapsed ? "h-8" : "h-9 pointer-coarse:h-11"
                )}
              />
            }
          >
            <Switcher
              appLogo={
                <Brand className="h-6 max-w-10 group-data-[collapsible=icon]:max-w-6">
                  <LogoMark className="h-6" />
                </Brand>
              }
            />
          </ModuleView>
        </div>
        {collapsed ? null : <CloseSidebar />}
      </SidebarHeader>
    </>
  )
}

/** Set while the sidebar's button is replaced by the other one. */
let toggled = false

/** Opening or closing swaps the button, so the new one takes the focus. */
const takeFocus = (button: HTMLButtonElement | null) => {
  if (button && toggled) button.focus()
  if (button) toggled = false
}

function CloseSidebar() {
  const { isMobile } = useSidebar()
  return (
    <SidebarTrigger
      ref={takeFocus}
      onClick={() => {
        toggled = !isMobile
      }}
      aria-label="Close sidebar"
      className="shrink-0 text-sidebar-foreground hover:bg-transparent hover:text-foreground"
    />
  )
}

/**
 * The header of the collapsed sidebar: a button that opens it. Given a mark,
 * the mark shows until the button is pointed at or focused.
 */
function OpenSidebar({ children }: { children?: ReactNode }) {
  const { toggleSidebar } = useSidebar()
  return (
    <SidebarHeader className="h-11 items-center justify-center py-0">
      <Tooltip>
        <TooltipTrigger
          render={
            <button
              ref={takeFocus}
              type="button"
              aria-label="Open sidebar"
              className="group/brand grid size-8 place-items-center rounded-sm text-sidebar-foreground ring-sidebar-ring outline-hidden transition-colors duration-100 hover:text-foreground focus-visible:ring-2"
              onClick={() => {
                toggled = true
                toggleSidebar()
              }}
            />
          }
        >
          {children}
          <Icon
            icon={SidebarLeftIcon}
            className={cn(
              "col-start-1 row-start-1 size-4",
              children &&
                "invisible group-hover/brand:visible group-focus-visible/brand:visible"
            )}
          />
        </TooltipTrigger>
        <TooltipContent side="right">Open sidebar</TooltipContent>
      </Tooltip>
    </SidebarHeader>
  )
}
