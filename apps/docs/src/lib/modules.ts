import {
  Building06Icon,
  Layout01Icon,
  Message01Icon,
  ShieldKeyIcon,
} from "@hugeicons/core-free-icons"

/** The modules people can install today, with the icon each has in the admin. */
export const moduleIcons = {
  auth: ShieldKeyIcon,
  organizations: Building06Icon,
  feedback: Message01Icon,
  admin: Layout01Icon,
}

export type ModuleId = keyof typeof moduleIcons

export const isModuleId = (id = ""): id is ModuleId => id in moduleIcons

export const count = (total: number, noun: string) =>
  `${total} ${noun}${total === 1 ? "" : "s"}`
