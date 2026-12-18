import { modulePath, settingsPath } from "@def9/admin-kit/host"
import type { IconData } from "@def9/ui/components/icon"
import { Home01Icon, PaintBoardIcon } from "@hugeicons/core-free-icons"
import { useLocation } from "@tanstack/react-router"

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

/** Whether a path is in the settings, which have their own sidebar. */
export const isSettings = (path: string) =>
  path === settingsHome.to || path.startsWith(`${settingsHome.to}/`)

/** Every settings page in the sidebar, the admin's own first. */
export function useSettingsItems(): NavItem[] {
  const { modules } = useShell()
  return [
    appearance,
    ...Object.entries(modules).flatMap(([id, { settings }]) =>
      settings.nav.map((item) => ({ ...item, to: settingsPath(id, item.to) }))
    ),
  ]
}

/**
 * Lists the sidebar's links for the area the open page is in, and finds the
 * one the page belongs to.
 */
export function useNavigation() {
  const { modules } = useShell()
  const settingsItems = useSettingsItems()
  const { pathname } = useLocation()
  const path = pathname.replace(/(?<=.)\/$/, "")
  const area: Area = isSettings(path) ? "settings" : "app"
  const items: NavItem[] =
    area === "settings"
      ? settingsItems
      : [
          home,
          ...Object.entries(modules).flatMap(([id, { nav }]) =>
            nav.map((item) => ({ ...item, to: modulePath(id, item.to) }))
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
