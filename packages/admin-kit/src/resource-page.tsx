import type {
  InfiniteQueryOptions,
  MutationOptions,
  QueryOptions,
} from "@def9/client/query"
import type { Contract, Resource, ResourceOperationName } from "@def9/core"
import { Button } from "@def9/ui/components/button"
import { EmptyState } from "@def9/ui/components/empty-state"
import { SkeletonButton, SkeletonText } from "@def9/ui/components/skeleton"
import {
  useMutation,
  useSuspenseInfiniteQuery,
  useSuspenseQuery,
} from "@tanstack/react-query"
import { Suspense, useContext, useState } from "react"

import { ConfirmDialog } from "./confirm-dialog.tsx"
import { GrantsContext, useModule, useTenant } from "./context.ts"
import type { ResourcePage } from "./define-admin.ts"
import { AdminPage, AdminPageSkeleton } from "./page.tsx"
import { useModuleNavigate, useModuleParams } from "./navigation.tsx"
import { permitted, resourcePath, type ResourceView } from "./resource.ts"
import { caption, display, writable, type Row } from "./resource-fields.ts"
import { ResourceForm } from "./resource-form.tsx"

// After resourceOf validates the dynamic key, each operation has the standard
// resource client shape. Only enabled operations are mounted.
type Queries = {
  list: {
    infiniteQueryOptions(input: {
      limit: number
    }): InfiniteQueryOptions<{ data: Row[] }>
  }
  get: { queryOptions(input: { id: string }): QueryOptions<Row> }
} & Record<
  "create" | "update" | "remove",
  { mutationOptions(): MutationOptions<unknown, Record<string, unknown>> }
>

export function createResourcePage(
  contract: Contract,
  resource: Resource,
  config: ResourcePage,
  view: ResourceView
) {
  const { label, icon, details: Details, to } = config
  const back = { to, label }
  const names = Object.keys(resource.entity.shape)
  const title =
    names.find((key) => ["title", "name", "email"].includes(key)) ??
    names.find((key) => !["id", "createdAt", "updatedAt"].includes(key)) ??
    "id"
  function useResource() {
    const { q, id } = useModule(contract)
    const tenant = useTenant()
    const grants = useContext(GrantsContext)
    const queries = (q as unknown as Record<string, Queries>)[config.name]
    const can = (action: ResourceOperationName) =>
      permitted(resource, action, id, grants, tenant.id)
    return { queries, can }
  }
  function List() {
    const navigate = useModuleNavigate()
    const { queries, can } = useResource()
    const list = useSuspenseInfiniteQuery(
      queries.list.infiniteQueryOptions({ limit: 25 })
    )
    const rows = list.data.pages.flatMap((page) => page.data)
    const add = can("create") &&
      writable(resource.operations.create!.input) && (
        <Button onClick={() => void navigate(resourcePath(to, "create"))}>
          New record
        </Button>
      )
    return (
      <AdminPage
        title={label}
        // An empty page has the button in the middle instead.
        actions={rows.length > 0 && add}
      >
        {rows.length === 0 ? (
          <EmptyState
            layout="page"
            icon={icon}
            heading={<h2>No records yet</h2>}
            actions={add}
          >
            Each one shows here once it’s added.
          </EmptyState>
        ) : (
          <ul className="divide-y border-y">
            {rows.map((row) => (
              <li
                key={row.id}
                className="flex flex-wrap items-center justify-between gap-space-medium py-space-medium"
              >
                <div className="grid min-w-0 gap-space-xsmall">
                  <span className="text-sm font-medium wrap-anywhere">
                    {display(row[title] ?? row.email ?? row.id)}
                  </span>
                  <span className="font-mono text-xs break-all text-muted-foreground">
                    {row.id}
                  </span>
                </div>
                {can("get") && (
                  <Button
                    variant="outline"
                    size="sm"
                    aria-label={"View " + String(row[title] ?? row.id)}
                    onClick={() =>
                      void navigate(resourcePath(to, "get"), { id: row.id })
                    }
                  >
                    View
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
        {list.error && <p role="alert">{list.error.message}</p>}
        {list.hasNextPage && (
          <Button
            variant="outline"
            disabled={list.isFetchingNextPage}
            onClick={() => void list.fetchNextPage()}
          >
            Load more
          </Button>
        )}
      </AdminPage>
    )
  }
  function ListSkeleton() {
    const { can } = useResource()
    const add =
      can("create") && writable(resource.operations.create!.input) ? (
        <SkeletonButton className="w-25" />
      ) : null
    return (
      <AdminPageSkeleton label="Loading records…" title={label} actions={add}>
        <ul className="divide-y border-y">
          {["w-40", "w-56", "w-32", "w-48", "w-36"].map((width) => (
            <li
              key={width}
              className="flex flex-wrap items-center justify-between gap-space-medium py-space-medium"
            >
              <div className="grid min-w-0 gap-space-xsmall">
                <span className="text-sm">
                  <SkeletonText className={width} />
                </span>
                <span className="text-xs">
                  <SkeletonText className="w-44" />
                </span>
              </div>
              {can("get") && <SkeletonButton size="sm" className="w-12" />}
            </li>
          ))}
        </ul>
      </AdminPageSkeleton>
    )
  }
  function Editor({ row, close }: { row?: Row; close: () => void }) {
    const { queries } = useResource()
    const action = row ? "update" : "create"
    const mutation = useMutation(queries[action].mutationOptions())
    return (
      <AdminPage
        title={row ? "Edit record" : "New record"}
        width="narrow"
        back={back}
      >
        <ResourceForm
          schema={resource.operations[action]!.input}
          row={row}
          save={async (input) => {
            await mutation.mutateAsync(input)
            close()
          }}
          cancel={close}
        />
      </AdminPage>
    )
  }
  function Delete({ id, close }: { id: string; close: () => void }) {
    const { queries } = useResource()
    const remove = useMutation(queries.remove.mutationOptions())
    return (
      <ConfirmDialog
        trigger={<Button variant="destructive">Delete</Button>}
        title="Delete record?"
        description={"This permanently deletes " + id + "."}
        confirmLabel="Delete"
        pendingLabel="Deleting…"
        onConfirm={async () => {
          await remove.mutateAsync({ id })
          close()
        }}
      />
    )
  }
  function Detail({ id, close }: { id: string; close: () => void }) {
    const { queries, can } = useResource()
    const { data: row } = useSuspenseQuery(queries.get.queryOptions({ id }))
    const [editing, edit] = useState(false)
    const editable =
      can("update") && writable(resource.operations.update!.input)
    if (editable && editing)
      return <Editor row={row} close={() => edit(false)} />
    return (
      <AdminPage
        title={String(row[title] ?? row.email ?? id)}
        width="narrow"
        back={back}
      >
        <dl className="divide-y text-sm">
          {names.map((name) => (
            <div
              key={name}
              className="grid gap-space-small py-space-medium sm:grid-cols-3"
            >
              <dt className="text-muted-foreground">{caption(name)}</dt>
              <dd className="wrap-anywhere sm:col-span-2">
                {display(row[name])}
              </dd>
            </div>
          ))}
        </dl>
        <div className="flex flex-wrap gap-space-small">
          {editable && <Button onClick={() => edit(true)}>Edit</Button>}
          {can("remove") && <Delete id={id} close={close} />}
        </div>
        {Details && <Details id={id} />}
      </AdminPage>
    )
  }
  function DetailSkeleton() {
    const { can } = useResource()
    return (
      <AdminPageSkeleton label="Loading the record…" width="narrow" back={back}>
        <dl className="divide-y text-sm">
          {names.map((name) => (
            <div
              key={name}
              className="grid gap-space-small py-space-medium sm:grid-cols-3"
            >
              <dt className="text-muted-foreground">{caption(name)}</dt>
              <dd className="sm:col-span-2">
                <SkeletonText className="w-48" />
              </dd>
            </div>
          ))}
        </dl>
        <div className="flex flex-wrap gap-space-small">
          {can("update") && writable(resource.operations.update!.input) && (
            <SkeletonButton className="w-13" />
          )}
          {can("remove") && <SkeletonButton className="w-17" />}
        </div>
      </AdminPageSkeleton>
    )
  }
  return function ResourceScreen() {
    const navigate = useModuleNavigate()
    const { id } = useModuleParams<"id">()
    const { can } = useResource()
    const close = () => void navigate(to)
    if (
      !can("list") ||
      !can(view) ||
      (view === "create" && !writable(resource.operations.create!.input))
    ) {
      return (
        <AdminPage title="Page unavailable" back={back}>
          This action is unavailable.
        </AdminPage>
      )
    }
    if (view === "create") return <Editor close={close} />
    if (view === "get")
      return (
        <Suspense fallback={<DetailSkeleton />}>
          <Detail id={id} close={close} />
        </Suspense>
      )
    return (
      <Suspense fallback={<ListSkeleton />}>
        <List />
      </Suspense>
    )
  }
}
