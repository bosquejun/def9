import {
  permissionSchema,
  declaresPermission,
  type Contract,
  type Permission,
} from "@def9/core"
import { resourceOf, resourcePath } from "./resource.ts"
import { iconData, load, pagePath, type Load } from "./fields.ts"
import { resolveRecords, searchSchema } from "./search.ts"
import type { FindTenantBrand } from "./tenant-brand.ts"
import type { ComponentType, ReactNode } from "react"
import { z } from "zod"

export type { Load }

function component<Props = {}>() {
  // memo() and lazy() return objects, which React also renders.
  return z.custom<ComponentType<Props>>(
    (value) =>
      typeof value === "function" ||
      (typeof value === "object" && value !== null && "$$typeof" in value),
    "Expected a React component"
  )
}
/** Where a module's widgets can appear. */
export const widgetSlots = [
  "home",
  "topbar.start",
  "topbar.end",
  "sidebar.header",
  "sidebar.footer",
] as const
export type WidgetSlot = (typeof widgetSlots)[number]

const navItemSchema = z.strictObject({
  requires: permissionSchema.optional(),
  label: z.string().trim().min(1).describe("Text in the sidebar."),
  icon: iconData
    .optional()
    .describe(
      "Icon beside the label, such as Message01Icon from @hugeicons/core-free-icons."
    ),
  to: pagePath
    .default("/")
    .describe("The module's page it opens. Defaults to its first page, /."),
  keywords: z
    .array(z.string().min(1))
    .optional()
    .describe("Other words the admin's search finds the page by."),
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
      "Shown only to people who may open the admin app-wide, such as staff, and not to someone who only runs their own organization. Unless it runs in a tenant, it's about the whole app, so it's hidden while a tenant is open. Set inTenant to \"optional\" to keep it there. The API still decides what anyone can do."
    ),
  inTenant: z
    .union([z.boolean(), z.literal("optional")])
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
        "Settings pages by path under the module's own, such as /sessions for /admin/settings/auth/sessions."
      ),
    nav: navItems.describe("Where the pages appear in the settings sidebar."),
  })
  .prefault({})

const resourcePage = z.strictObject({
  name: z.string().min(1),
  label: z.string().trim().min(1),
  to: pagePath.refine(
    (path) => !path.includes("$"),
    "Use a static resource path"
  ),
  icon: iconData.optional(),
  group: z.string().min(1).optional(),
  settings: z.boolean().default(false),
  staffOnly: z.boolean().default(false),
  details: component<{ id: string }>().optional(),
})
export type ResourcePage = z.output<typeof resourcePage>

export const adminSchema = z
  .strictObject({
    pages: z
      .record(pagePath, load())
      .default({})
      .describe(
        "Pages by path under the module's own, such as / for /admin/feedback. Read a part like $id with useModuleParams()."
      ),
    nav: navItems.describe("Where the module appears in the sidebar."),
    shell: component<{ children: ReactNode }>()
      .optional()
      .describe(
        "A layout for the signed-in admin, used when admin({ shellModule }) names this module. Render children for the open page."
      ),
    resources: z.array(resourcePage).default([]),
    search: searchSchema.describe(
      "What the admin's search finds in the module besides its pages."
    ),
    settings: settingsSchema.describe(
      "Pages in the admin's settings, which has a sidebar of its own."
    ),
    widgets: z
      .array(
        z.strictObject({
          requires: permissionSchema.optional(),
          inTenant: z.union([z.boolean(), z.literal("optional")]).optional(),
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
        pages: z
          .record(pagePath, load())
          .default({})
          .describe(
            "Pages anyone can open, signed in or not, by path under the module's own. They look like the sign-in screen. Auth has /return, where people come back to from Google."
          ),
      })
      .optional()
      .describe("How people sign in. The module that provides auth sets it."),
    tenants: z
      .strictObject({
        switcher: load<TenantSwitcherProps>().describe(
          "Takes the logo's place at the top of the sidebar, shows the open tenant and opens another. Read and change it with useTenant()."
        ),
        start: load().describe(
          "Shown to someone who can only use the admin inside a tenant, before they open one: a list to pick from, or a way to create one."
        ),
        brand: z
          .custom<FindTenantBrand>(
            (value) => typeof value === "function",
            "Expected a function that finds a tenant's name and logo"
          )
          .optional()
          .describe(
            "Finds the name and logo that the page shows in place of the app's, from its sign-in screen to the browser tab. It runs before anyone has signed in, so it only calls public operations. It returns null for a page of the app itself. Read what it found with useTenant().brand."
          ),
        welcome: load()
          .optional()
          .describe(
            "Shown below the sign-in screen's heading to a visitor, such as what the link they followed invites them to. It renders nothing when there is nothing to say."
          ),
        invite: z
          .custom<() => string | null>(
            (value) => typeof value === "function",
            "Expected a function that reads the invite in the address"
          )
          .optional()
          .describe(
            "Reads the invite in the page's address. It goes to the sign-in screen while brand finds the tenant it's for, because an open one lets someone sign up in an app that turned that off."
          ),
      })
      .optional()
      .describe(
        "How people pick the tenant, such as an organization, the admin works in. The module that provides tenants sets it."
      ),
  })
  .superRefine(({ nav, pages, settings, search }, context) => {
    for (const { label, to, area } of search.actions) {
      const known = area === "settings" ? settings.pages : pages
      // A resource's pages are added after parsing.
      if (to === undefined || Object.hasOwn(known, to) || to.endsWith("/new"))
        continue
      context.addIssue({
        code: "custom",
        path: ["search", "actions"],
        message: `${label} opens ${to}, which isn't one of the module's ${area === "settings" ? "settings pages" : "pages"}`,
      })
    }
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
  /**
   * Whether to let visitors create an account. The admin asks for it when a
   * module provides tenants and none is open, since someone new can then join
   * or create one.
   */
  offerSignUp?: boolean
  /** The open invite they came with, which lets them sign up even if that's turned off. */
  invite?: string | undefined
  /** What to say below the heading, such as what a link invites someone to. */
  children?: ReactNode
}
export type AccountMenuProps = {
  /** Call it once the session has ended. The sign-in screen then shows. */
  onSignedOut: () => Promise<void>
}
export type TenantSwitcherProps = {
  /** The app's logo, 24px tall, to show while no tenant is open. */
  appLogo: ReactNode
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
  const parsed = adminSchema.parse(definition)
  const seen = new Set<string>()
  for (const config of parsed.resources) {
    const { name, label, to, group, icon, staffOnly } = config
    const section = config.settings ? parsed.settings : parsed
    const resource = resourceOf(contract, name)
    const list = resource.operations.list!
    const requires = typeof list.auth === "string" ? undefined : list.auth
    const inTenant =
      list.tenant === "optional" ? "optional" : list.tenant === "required"
    const item = section.nav.find((entry) => entry.to === to)
    if (!item)
      section.nav.push({
        label,
        to,
        group,
        icon,
        staffOnly,
        requires,
        inTenant,
      })
    else {
      item.requires ??= requires
      item.inTenant ??= inTenant
      item.staffOnly ||= staffOnly
    }
    for (const view of ["list", "create", "get"] as const) {
      if (!resource.operations[view]) continue
      const path = resourcePath(to, view)
      const routeKey = String(config.settings) + path
      if (seen.has(routeKey)) throw new Error("Duplicate resource page " + path)
      seen.add(routeKey)
      section.pages[path] ??= async () => {
        const { createResourcePage } = await import("./resource-page.tsx")
        return { default: createResourcePage(contract, resource, config, view) }
      }
    }
  }
  for (const path of Object.keys(parsed.account?.pages ?? {})) {
    if (Object.hasOwn(parsed.pages, path))
      throw new Error(
        `${path} can't be in both pages and account.pages, which anyone can open`
      )
  }
  addResourceEntries(contract, parsed)
  parsed.search.records = parsed.search.records.map((source) =>
    resolveRecords(contract, source)
  )
  for (const { label, to, area } of parsed.search.actions) {
    const known = area === "settings" ? parsed.settings.pages : parsed.pages
    if (to !== undefined && !Object.hasOwn(known, to))
      throw new Error(`${label} opens ${to}, which isn't one of the pages`)
  }
  const admin = Object.freeze({ ...parsed, contract })
  for (const item of [
    ...admin.nav,
    ...admin.settings.nav,
    ...admin.widgets,
    ...admin.search.actions,
    ...admin.search.records,
  ]) {
    if (
      item.requires &&
      !declaresPermission(contract.permissions, item.requires as Permission)
    )
      throw new Error(
        "Undeclared admin permission " + (item.requires as Permission).name
      )
  }
  defined.add(admin)
  return admin
}

/**
 * Adds a generated resource with a searchable list to the search: its records,
 * when they have a page, and a "New" action, when they can be created. A
 * module's own entry for the same operation or page takes its place.
 */
function addResourceEntries(
  contract: Contract,
  admin: z.output<typeof adminSchema>
) {
  for (const {
    name,
    label,
    to,
    icon,
    settings,
    staffOnly,
  } of admin.resources) {
    const resource = resourceOf(contract, name)
    const area = settings ? "settings" : "pages"
    const operation = `${name}.list`
    const fields = resource.search
    const { get, create } = resource.operations
    if (
      fields &&
      get &&
      !admin.search.records.some((entry) => entry.operation === operation)
    ) {
      admin.search.records.push({
        label,
        operation,
        icon,
        staffOnly,
        paginated: true,
        row: (record: Record<string, string | null>) => {
          const [title, detail] = fields
            .map((field) => record[field])
            .filter(Boolean) as string[]
          return {
            title: title ?? record.id!,
            detail,
            to: resourcePath(to, "get"),
            params: { id: record.id! },
            area,
          }
        },
      })
    }
    const path = resourcePath(to, "create")
    if (
      create &&
      !admin.search.actions.some(
        (entry) => entry.to === path && entry.area === area
      )
    ) {
      admin.search.actions.push({
        label: `New ${label.replace(/s$/, "").toLowerCase()}`,
        keywords: ["create", "add"],
        icon,
        to: path,
        area,
        staffOnly,
        requires:
          typeof create.auth === "string" ? undefined : (create.auth as object),
        inTenant:
          create.tenant === "optional"
            ? "optional"
            : create.tenant === "required",
      })
    }
  }
}

export function isModuleAdmin(value: unknown): value is ModuleAdmin {
  return typeof value === "object" && value !== null && defined.has(value)
}
