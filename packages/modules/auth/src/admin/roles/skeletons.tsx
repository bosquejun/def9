import {
  AdminPageSkeleton,
  PageTabs,
  usePermission,
  useTenant,
} from "@def9/admin-kit"
import {
  Skeleton,
  SkeletonButton,
  SkeletonField,
  SkeletonGroup,
  SkeletonText,
} from "@def9/ui/components/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableRow,
} from "@def9/ui/components/table"
import type { ComponentProps } from "react"

import { contract, permissions } from "../../contract.ts"
import { RoleMembersHeader } from "./members.tsx"
import { nameField, newRolePage } from "./new-page.ts"
import { Stepper } from "./new-steps.tsx"
import { RoleTableHeader } from "./role-table.tsx"

type Tabs = ComponentProps<typeof PageTabs>["tabs"]

/** The roles page, open at its list. */
export function RolesSkeleton({
  tabs,
  ...page
}: {
  title: string
  description: string
  tabs: readonly Omit<Tabs[number], "content">[]
}) {
  return (
    <AdminPageSkeleton
      {...page}
      label="Loading roles…"
      actions={<SkeletonButton />}
    >
      <PageTabs
        label="Roles"
        orientation="horizontal"
        tabs={tabs.map((tab) => ({ ...tab, content: <RoleTableSkeleton /> }))}
      />
    </AdminPageSkeleton>
  )
}

function RoleTableSkeleton() {
  const { id: tenant } = useTenant()
  return (
    <Table>
      <RoleTableHeader />
      <TableBody>
        {["w-28", "w-20", "w-32", "w-24"].map((width) => (
          <TableRow key={width}>
            <TableCell className="py-space-small">
              <div>
                <SkeletonText className={width} />
              </div>
              <p className="text-xs">
                <SkeletonText className="w-40" />
              </p>
            </TableCell>
            {tenant === null ? (
              <TableCell>
                <span className="flex items-center gap-space-medium">
                  <Skeleton className="size-8 rounded-full" />
                  <SkeletonText className="w-14" />
                </span>
              </TableCell>
            ) : null}
            <TableCell>
              <span className="flex items-center gap-space-medium">
                <SkeletonText className="w-12 shrink-0" />
                <SkeletonText className="hidden h-1.5 w-40 rounded-full md:block" />
              </span>
            </TableCell>
            <TableCell className="hidden text-right md:table-cell">
              <SkeletonText className="w-20" />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

/** One role, open at its permissions. */
export function RoleSkeleton({
  tabs,
  back,
}: {
  tabs: readonly Omit<Tabs[number], "content">[]
  back: { to: string; label: string }
}) {
  return (
    <AdminPageSkeleton
      back={back}
      label="Loading the role…"
      description={<SkeletonText className="w-64 sm:w-96" />}
    >
      <PageTabs
        label="Role"
        orientation="horizontal"
        width="narrow"
        tabs={tabs.map((tab, index) => ({
          ...tab,
          meta:
            index < tabs.length - 1 ? (
              <SkeletonText className="w-4" />
            ) : undefined,
          content: <PermissionsSkeleton />,
        }))}
      />
    </AdminPageSkeleton>
  )
}

/** The checklist, with its modules open as they are in a small app. */
function PermissionsSkeleton() {
  return (
    <div className="grid gap-space-xlarge">
      <div className="flex flex-wrap items-center gap-space-small">
        <p className="mr-auto">
          <SkeletonText className="w-44" />
        </p>
        <SkeletonButton className="w-44" />
        <SkeletonButton className="w-full max-sm:order-last sm:w-44" />
        <SkeletonButton className="w-8 pointer-coarse:w-11" />
      </div>
      <div className="grid gap-space-medium">
        {[["w-28"], ["w-20", "w-32", "w-24", "w-36"], ["w-40", "w-28"]].map(
          (rows, index) => (
            <div
              key={index}
              className="overflow-hidden rounded-lg border bg-card"
            >
              <div className="flex items-center gap-space-small border-b bg-muted/30 px-space-medium py-space-medium">
                <SkeletonText className="size-4 shrink-0" />
                <SkeletonText className="w-14" />
                <span className="ml-auto flex items-center gap-space-medium text-xs">
                  <SkeletonText className="w-10" />
                  <SkeletonText className="size-4" />
                </span>
              </div>
              <ul className="py-space-xsmall">
                {rows.map((width) => (
                  <li
                    key={width}
                    className="flex items-center gap-space-small px-space-medium py-space-small"
                  >
                    <SkeletonText className="size-4 shrink-0" />
                    <span className="min-w-0 flex-1">
                      <SkeletonText className={width} />
                    </span>
                    <span className="text-xs">
                      <SkeletonText className="w-24" />
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )
        )}
      </div>
    </div>
  )
}

/** Who holds a role, in its People tab. */
export function RoleMembersSkeleton() {
  const { id: tenant } = useTenant()
  const listsUsers = usePermission(contract, permissions.users.list)
  const canListUsers = listsUsers && tenant === null
  return (
    <SkeletonGroup label="Loading people…">
      <div className="grid gap-space-large">
        <div className="flex flex-wrap items-center justify-between gap-space-medium">
          <p className="text-pretty text-muted-foreground">
            Everyone here gets what this role grants.
          </p>
          {canListUsers && (
            <div className="flex w-full gap-space-small sm:w-auto">
              <SkeletonButton className="min-w-0 flex-1 sm:w-72 sm:flex-none" />
              <SkeletonButton className="w-16" />
            </div>
          )}
        </div>
        <Table>
          <RoleMembersHeader />
          <TableBody>
            {["w-28", "w-36", "w-24"].map((width) => (
              <TableRow key={width}>
                <TableCell>
                  <span className="flex items-center gap-space-small">
                    <Skeleton className="size-8 shrink-0 rounded-full" />
                    <span className="grid min-w-0">
                      <span>
                        <SkeletonText className={width} />
                      </span>
                      <span>
                        <SkeletonText className="w-44" />
                      </span>
                    </span>
                  </span>
                </TableCell>
                <TableCell className="hidden sm:table-cell">
                  <SkeletonText className="w-20" />
                </TableCell>
                <TableCell className="text-right">
                  <SkeletonButton size="sm" className="w-16" />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </SkeletonGroup>
  )
}

/** The first step of creating a role. */
export function NewRoleSkeleton() {
  const canListUsers = usePermission(contract, permissions.users.list)
  const { steps, ...page } = newRolePage(canListUsers)
  const summaries = [
    "Not named yet",
    <SkeletonText className="w-28" />,
    "0 people",
  ]
  return (
    <AdminPageSkeleton {...page} label="Loading permissions…">
      <div className="mx-auto grid w-full max-w-3xl gap-space-xlarge">
        <Stepper
          steps={steps.map((label, index) => ({
            label,
            summary: summaries[index],
          }))}
          current={0}
          reached={0}
          onSelect={() => {}}
        />
        <div className="max-w-md">
          <SkeletonField label={nameField.label} hint={nameField.hint} />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-space-large gap-y-space-medium border-t pt-space-large">
          <p className="text-sm text-muted-foreground tabular-nums">
            Step 1 of {steps.length}
          </p>
          <div className="ml-auto flex items-center gap-space-small">
            <SkeletonButton className="w-17" />
            <SkeletonButton />
          </div>
        </div>
      </div>
    </AdminPageSkeleton>
  )
}
