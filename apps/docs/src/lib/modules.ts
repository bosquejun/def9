import type { IconData } from "@def9/ui/components/icon"
import type { PieceShape } from "@def9/ui/lib/piece"
import {
  Building06Icon,
  CreditCardIcon,
  DashboardSpeed01Icon,
  Layout01Icon,
  ShieldKeyIcon,
} from "@hugeicons/core-free-icons"

/** The modules people can install today, with the icon each has in the admin. */
export const moduleIcons = {
  auth: ShieldKeyIcon,
  organizations: Building06Icon,
  billing: CreditCardIcon,
  admin: Layout01Icon,
}

/** The icon of every package Def9 publishes, for the directory. */
export const packageIcons: Record<string, IconData> = {
  ...moduleIcons,
  "plan-limits": DashboardSpeed01Icon,
}

export type ModuleId = keyof typeof moduleIcons

export const isModuleId = (id = ""): id is ModuleId => id in moduleIcons

export const count = (total: number, noun: string) =>
  `${total} ${noun}${total === 1 ? "" : "s"}`

/**
 * Each module keeps its shape in every drawing. In the hero, a tab on one meets
 * a socket on the next, and the outer edge has both, so more can be added.
 */
export const moduleShapes: Record<ModuleId, PieceShape> = {
  admin: ["tab", "tab", "tab", "socket"],
  organizations: ["socket", "tab", "tab", "socket"],
  billing: ["tab", "socket", "tab", "socket"],
  auth: ["socket", "socket", "tab", "tab"],
}
