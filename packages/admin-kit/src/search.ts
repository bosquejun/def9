import type { Contract, Operation } from "@def9/core"
import type { IconSvgElement } from "@hugeicons/react"
import { z } from "zod"

import { iconData, load, pagePath } from "./fields.ts"

const area = z
  .enum(["pages", "settings"])
  .default("pages")
  .describe("Whether the path is one of the module's pages or settings pages.")

const rules = {
  requires: z
    .custom<NonNullable<unknown>>((value) => typeof value === "object")
    .optional()
    .describe("Permission needed to see it."),
  staffOnly: z.boolean().optional(),
  inTenant: z.union([z.boolean(), z.literal("optional")]).optional(),
}

/** What an action that runs on the spot receives. */
export type SearchActionContext = {
  /** The client of the action's module, as useModule().api. */
  api: any
  /** Tells the admin the session has ended, which shows the sign-in screen. */
  signedOut(): Promise<void>
}
export type SearchActionRun = (
  context: SearchActionContext
) => void | Promise<void>

export const searchActionSchema = z
  .strictObject({
    label: z.string().trim().min(1).describe('What it does, as "New role".'),
    keywords: z
      .array(z.string().min(1))
      .default([])
      .describe("Other words to match it by."),
    icon: iconData.optional(),
    to: pagePath.optional().describe("The page it opens."),
    area,
    run: z
      .custom<() => Promise<{ default: SearchActionRun }>>(
        (value) => typeof value === "function",
        'Expected a loader, as () => import("./sign-out.ts")'
      )
      .optional()
      .describe(
        "Does it on the spot. Only for one step that is easy to undo, never a delete."
      ),
    ...rules,
  })
  .refine(
    ({ to, run }) => (to === undefined) !== (run === undefined),
    "An action has either to, the page it opens, or run"
  )

export const searchRowSchema = z.strictObject({
  title: z.string().min(1),
  detail: z.string().optional(),
  to: pagePath.optional(),
  params: z.record(z.string(), z.string()).optional(),
  area,
  tenant: z
    .string()
    .optional()
    .describe("A tenant to open instead of a page, such as an organization."),
})
export type SearchRow = z.input<typeof searchRowSchema>

export const searchRecordsSchema = z.strictObject({
  label: z
    .string()
    .trim()
    .min(1)
    .describe('The group\'s name, as "Customers".'),
  operation: z
    .string()
    .min(1)
    .describe(
      'A query of the module with a search input, such as listCustomers or "users.list".'
    ),
  icon: iconData.optional(),
  row: z
    .custom<(record: any) => SearchRow>(
      (value) => typeof value === "function",
      "Expected a function from a record to its row"
    )
    .describe("What a record shows and where it leads."),
  paginated: z
    .boolean()
    .default(false)
    .describe("Set by defineAdmin() from the operation."),
  ...rules,
})

export const searchSchema = z
  .strictObject({
    actions: z.array(searchActionSchema).default([]),
    records: z.array(searchRecordsSchema).default([]),
  })
  .prefault({})

export type SearchAction = z.output<typeof searchActionSchema>
export type SearchRecords = z.output<typeof searchRecordsSchema>

/**
 * Takes a record source's permission and tenant scope from its operation, and
 * refuses one that can't be searched.
 */
export function resolveRecords(contract: Contract, source: SearchRecords) {
  const [name, inResource] = source.operation.split(".")
  const entry = contract.operations[name!]
  const operation = (
    entry && "kind" in entry
      ? entry.operations[inResource as keyof typeof entry.operations]
      : entry
  ) as Operation | undefined
  if (!operation) {
    throw new Error(`Search names no operation ${source.operation}`)
  }
  const parsed = operation.input.safeParse({ search: "ab" })
  if ((parsed.data as { search?: unknown } | undefined)?.search !== "ab") {
    throw new Error(
      `${source.operation} can't be searched. Add search: searchInput to its input.`
    )
  }
  const paginated = "paginate" in operation && operation.paginate === true
  return {
    ...source,
    paginated,
    requires:
      source.requires ??
      (typeof operation.auth === "string" ? undefined : operation.auth),
    inTenant:
      source.inTenant ??
      (operation.tenant === "optional"
        ? ("optional" as const)
        : operation.tenant === "required"),
  }
}

/** The icon type, for the admin's own entries. */
export type SearchIcon = IconSvgElement
