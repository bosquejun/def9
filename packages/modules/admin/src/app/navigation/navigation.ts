import {
  GrantsContext,
  type Grants,
  modulePath,
  settingsPath,
  type ModuleAdmin,
} from "@def9/admin-kit/host"
import { useContext } from "react"
import { useTenant } from "@def9/admin-kit"
import type { IconData } from "@def9/ui/components/icon"
import {
  Analytics01Icon,
  Home01Icon,
  PaintBoardIcon,
} from "@hugeicons/core-free-icons"
import { useLocation } from "@tanstack/react-router"

import { permissions } from "../../contract.ts"
import { useShell } from "../shell/context.ts"

export type NavItem = {
  to: string
  label: string
  icon?: IconData
  /** The sidebar group it belongs to, by label. */
  group?: string | undefined
}

/** The two halves of the admin, each with its own sidebar. */
export type Area = "app" | "settings"

const home: NavItem = { to: "/", label: "Home", icon: Home01Icon }
export const settingsHome: NavItem = { to: "/settings", label: "Settings" }

/** The admin's own settings, before any module's. */
export const appearance: NavItem = {
  to: "/settings/admin/appearance",
  label: "Appearance",
  icon: PaintBoardIcon,
  group: "Personal",
}

/** What the app shares with Def9, for people who may decide it. */
export const usageData: NavItem = {
  to: "/settings/admin/usage",
  label: "Usage data",
  icon: Analytics01Icon,
  group: "App",
}

/** Whether the person may decide what the app shares with Def9. */
export const useDecidesUsage = () =>
  useContext(GrantsContext).global.includes(
    `admin:${permissions.manageUsage.name}`
  )

/** Whether to list that choice, which is about the platform and no tenant. */
export function useManagesUsage() {
  const { id: tenant } = useTenant()
  return useDecidesUsage() && tenant === null
}

/** Whether a path is in the settings, which have their own sidebar. */
export const isSettings = (path: string) =>
  path === settingsHome.to || path.startsWith(`${settingsHome.to}/`)

/** Whether every operation of a module's contract runs in a tenant. */
export function runsInTenant({ contract }: ModuleAdmin) {
  const operations = Object.values(contract.operations).flatMap((entry) =>
    "kind" in entry ? Object.values(entry.operations) : [entry]
  )
  return (
    operations.length > 0 &&
    operations.every((operation) => operation?.tenant === "required")
  )
}

type Rule = Partial<
  Pick<ModuleAdmin["nav"][number], "staffOnly" | "inTenant" | "requires">
>

/**
 * Whether a rule is for a screen about the platform: staff use it, and it
 * works outside every tenant. "optional" keeps one inside a tenant too.
 */
function isPlatformOnly(module: ModuleAdmin, rule: Rule) {
  return rule.staffOnly === true && !(rule.inTenant ?? runsInTenant(module))
}

export function visibleTo(
  id: string,
  module: ModuleAdmin,
  rule: Rule,
  staff: boolean,
  tenant: string | null,
  grants: Grants,
  hasTenantSelector = true
) {
  const scoped = rule.inTenant ?? (hasTenantSelector && runsInTenant(module))
  if ((rule.staffOnly && !staff) || (scoped === true && tenant === null))
    return false
  if (tenant !== null && isPlatformOnly(module, rule)) return false
  return (
    !rule.requires ||
    grants[scoped && tenant ? "current" : "global"].includes(
      id + ":" + rule.requires.name
    )
  )
}

export function useVisible() {
  const { id: tenant, staff } = useTenant()
  const { tenants } = useShell()
  const grants = useContext(GrantsContext)
  return (id: string, module: ModuleAdmin, rule: Rule) =>
    visibleTo(id, module, rule, staff, tenant, grants, Boolean(tenants))
}

/**
 * Whether the person could open the page on the platform, but not in the
 * tenant that is open.
 */
export function useOnPlatform() {
  const { id: tenant, staff } = useTenant()
  const grants = useContext(GrantsContext)
  return (id: string, module: ModuleAdmin, rule: Rule) =>
    tenant !== null &&
    isPlatformOnly(module, rule) &&
    visibleTo(id, module, rule, staff, null, grants)
}

/** Detail and edit routes inherit the nearest navigation entry's access rule. */
export function pageRule(items: ModuleAdmin["nav"], page: string) {
  return (
    items
      .filter(
        ({ to }) => to === page || to === "/" || page.startsWith(to + "/")
      )
      .sort((a, b) => b.to.length - a.to.length)[0] ?? {}
  )
}

/** Every settings page in the sidebar, the admin's own first. */
export function useSettingsItems(): NavItem[] {
  const { modules } = useShell()
  const visible = useVisible()
  const managesUsage = useManagesUsage()
  return [
    appearance,
    ...Object.entries(modules).flatMap(([id, module]) =>
      module.settings.nav
        .filter((item) => visible(id, module, item))
        .map((item) => ({ ...item, to: settingsPath(id, item.to) }))
    ),
    ...(managesUsage ? [usageData] : []),
  ]
}

/**
 * Lists the sidebar's links for the area the open page is in, and finds the
 * one the page belongs to.
 */
export function useNavigation() {
  const { modules } = useShell()
  const visible = useVisible()
  const settingsItems = useSettingsItems()
  const { pathname } = useLocation()
  const path = pathname.replace(/(?<=.)\/$/, "")
  const area: Area = isSettings(path) ? "settings" : "app"
  const items: NavItem[] =
    area === "settings"
      ? settingsItems
      : [
          home,
          ...Object.entries(modules).flatMap(([id, module]) =>
            module.nav
              .filter((item) => visible(id, module, item))
              .map((item) => ({ ...item, to: modulePath(id, item.to) }))
          ),
        ]
  // The longest match wins, so /feedback/archive isn't also /feedback.
  const [current] = items
    .filter(
      ({ to }) => path === to || (to !== "/" && path.startsWith(`${to}/`))
    )
    .sort((a, b) => b.to.length - a.to.length)
  return {
    area,
    items,
    home: area === "settings" ? settingsHome : home,
    current,
    isExact: current?.to === path,
  }
}
