import type { IconSvgElement } from "@hugeicons/react"
import type { Contract } from "def9"
import type { ComponentType } from "react"
import { z } from "zod"

/** Loads a component when it is first shown, as () => import("./list.tsx"). */
export type Load<Props = {}> = () => Promise<{ default: ComponentType<Props> }>

function component<Props = {}>() {
  // memo() and lazy() return objects, which React also renders.
  return z.custom<ComponentType<Props>>(
    (value) =>
      typeof value === "function" ||
      (typeof value === "object" && value !== null && "$$typeof" in value),
    "Expected a React component"
  )
}
function load<Props = {}>() {
  return z.custom<Load<Props>>(
    (value) => typeof value === "function",
    'Expected a loader, as () => import("./page.tsx")'
  )
}

/** Where a module's widgets can appear. */
export const widgetSlots = ["home", "topbar.start", "topbar.end"] as const
export type WidgetSlot = (typeof widgetSlots)[number]

/** An icon's drawing, such as `Message01Icon` from @hugeicons/core-free-icons. */
const iconData = z.custom<IconSvgElement>(
  (value) =>
    Array.isArray(value) &&
    value.every(
      (part) =>
        Array.isArray(part) &&
        typeof part[0] === "string" &&
        typeof part[1] === "object"
    ),
  "Expected an icon from @hugeicons/core-free-icons, such as Message01Icon"
)

const pagePath = z
  .string()
  .regex(
    /^\/(?:(?:[a-z0-9]+(?:-[a-z0-9]+)*|\$[a-zA-Z][a-zA-Z0-9]*)(?:\/(?:[a-z0-9]+(?:-[a-z0-9]+)*|\$[a-zA-Z][a-zA-Z0-9]*))*)?$/,
    'Expected "/" or a path such as /archive or /$id'
  )

const navItemSchema = z.strictObject({
  label: z.string().trim().min(1).describe("Text in the sidebar."),
  icon: iconData
    .optional()
    .describe(
      "Icon beside the label, such as Message01Icon from @hugeicons/core-free-icons."
    ),
  to: pagePath
    .default("/")
    .describe("The module's page it opens. Defaults to its first page, /."),
  group: z
    .string()
    .trim()
    .min(1)
    .max(40)
    .optional()
    .describe(
      "Label of the sidebar group it belongs to, such as Content. Items of any module with the same label share one group, in install order. Items without one come first, unlabelled."
    ),
  staffOnly: z
    .boolean()
    .optional()
    .describe(
      "Shown only to people who may open the admin app-wide, such as staff, and not to someone who only runs their own organization. The API still decides what anyone can do."
    ),
  inTenant: z
    .boolean()
    .optional()
    .describe(
      "Shown only while a tenant, such as an organization, is open. Defaults to whether every operation of the module's contract runs in one."
    ),
})

const navItems = z
  .union([navItemSchema, z.array(navItemSchema)])
  .optional()
  .transform((items) => (items === undefined ? [] : [items].flat()))

const settingsSchema = z
  .strictObject({
    pages: z
      .record(pagePath, load())
      .default({})
      .describe(
        "Settings pages by path under the module's own, such as /password for /admin/settings/auth/password."
      ),
    nav: navItems.describe("Where the pages appear in the settings sidebar."),
  })
  .prefault({})

export const adminSchema = z
  .strictObject({
    pages: z
      .record(pagePath, load())
      .default({})
      .describe(
        "Pages by path under the module's own, such as / for /admin/feedback. Read a part like $id with useModuleParams()."
      ),
    nav: navItems.describe("Where the module appears in the sidebar."),
    settings: settingsSchema.describe(
      "Pages in the admin's settings, which has a sidebar of its own."
    ),
    widgets: z
      .array(
        z.strictObject({
          slot: z
            .enum(widgetSlots)
            .describe(
              "Where it appears: home is the admin's first page, topbar.start follows the breadcrumbs, and topbar.end sits before the theme button."
            ),
          component: component(),
        })
      )
      .default([])
      .describe("Small parts of the module shown outside its own pages."),
    account: z
      .strictObject({
        signIn: load<SignInProps>().describe(
          "Screen for a visitor. It covers everything needed to get signed in."
        ),
        menu: load<AccountMenuProps>().describe(
          "Shows who is signed in, and lets them sign out."
        ),
      })
      .optional()
      .describe("How people sign in. The module that provides auth sets it."),
    tenants: z
      .strictObject({
        switcher: load().describe(
          "Sits at the top of the sidebar, shows the open tenant and opens another. Read and change it with useTenant()."
        ),
        start: load().describe(
          "Shown to someone who can only use the admin inside a tenant, before they open one: a list to pick from, or a way to create one."
        ),
      })
      .optional()
      .describe(
        "How people pick the tenant, such as an organization, the admin works in. The module that provides tenants sets it."
      ),
  })
  .superRefine(({ nav, pages, settings }, context) => {
    const check = (
      items: typeof nav,
      pages: Record<string, unknown>,
      path: string[],
      kind: string
    ) => {
      for (const { label, to } of items) {
        if (Object.hasOwn(pages, to)) continue
        context.addIssue({
          code: "custom",
          path,
          message: `${label} opens ${to}, which isn't one of the module's ${kind}`,
        })
      }
    }
    check(nav, pages, ["nav"], "pages")
    check(settings.nav, settings.pages, ["settings", "nav"], "settings pages")
  })

export type SignInProps = {
  /** Call it once the visitor has a session. The admin then loads. */
  onSignedIn: () => Promise<void>
}
export type AccountMenuProps = {
  /** Call it once the session has ended. The sign-in screen then shows. */
  onSignedOut: () => Promise<void>
}

/**
 * A module's admin screens, as returned by defineAdmin(). An interface, so a
 * package's declarations can name it.
 */
export interface ModuleAdmin<
  Definition extends Contract = Contract,
> extends Readonly<z.output<typeof adminSchema>> {
  readonly contract: Definition
}

const defined = new WeakSet<object>()

/**
 * Declares a module's admin screens. Default-export it from the file the
 * module's `admin` loader imports, `() => import("./admin/index.ts")`.
 * @param contract The module's contract, which useModule() gives a client for.
 */
export function defineAdmin<const Definition extends Contract>(
  contract: Definition,
  definition: z.input<typeof adminSchema>
): ModuleAdmin<Definition> {
  const admin = Object.freeze({ ...adminSchema.parse(definition), contract })
  defined.add(admin)
  return admin
}

export function isModuleAdmin(value: unknown): value is ModuleAdmin {
  return typeof value === "object" && value !== null && defined.has(value)
}
