import {
  AdminPage,
  AdminPageSkeleton,
  ConfirmDialog,
  useModule,
  useTenant,
} from "@def9/admin-kit"
import { Button } from "@def9/ui/components/button"
import { Checkbox } from "@def9/ui/components/checkbox"
import { EmptyState } from "@def9/ui/components/empty-state"
import { LabelledInput } from "@def9/ui/components/labelled-input"
import {
  SkeletonButton,
  SkeletonGroup,
  SkeletonText,
} from "@def9/ui/components/skeleton"
import { ShieldKeyIcon } from "@hugeicons/core-free-icons"
import {
  useMutation,
  useQueryClient,
  useSuspenseInfiniteQuery,
  useSuspenseQuery,
} from "@tanstack/react-query"
import { Suspense, useState } from "react"
import { contract } from "../contract.ts"

/** Inside an organization, the page is about the keys that belong to it. */
function usePage() {
  const { id } = useTenant()
  return {
    title: "API keys",
    description:
      id === null
        ? "Give programs access through their own roles. Revoking a key stops its access immediately."
        : "Give programs access to this organization, and nothing outside it. Revoking a key stops its access immediately.",
  }
}

export default function ApiKeys() {
  return (
    <Suspense fallback={<KeysSkeleton />}>
      <Keys />
    </Suspense>
  )
}

const row =
  "flex flex-wrap items-center justify-between gap-space-medium border-b py-space-medium"

function KeysSkeleton() {
  const page = usePage()
  return (
    <AdminPageSkeleton
      {...page}
      label="Loading API keys…"
      actions={<SkeletonButton />}
    >
      <ul className="divide-y">
        {["w-32", "w-44", "w-36", "w-28"].map((width) => (
          <li key={width} className={row}>
            <div className="grid min-w-0 gap-space-xsmall text-sm">
              <span>
                <SkeletonText className={width} />
              </span>
              <span className="text-xs">
                <SkeletonText className="w-48" />
              </span>
              <span>
                <SkeletonText className="w-56" />
              </span>
            </div>
            <SkeletonButton size="sm" className="w-15" />
          </li>
        ))}
      </ul>
    </AdminPageSkeleton>
  )
}

function Keys() {
  const page = usePage()
  const { q } = useModule(contract)
  const [creating, start] = useState(false)
  const list = useSuspenseInfiniteQuery(
    q.listApiKeys.infiniteQueryOptions({ limit: 25 })
  )
  const revoke = useMutation(q.revokeApiKey.mutationOptions())
  const keys = list.data.pages.flatMap((page) => page.data)
  const create = <Button onClick={() => start(true)}>New API key</Button>
  return (
    <AdminPage
      {...page}
      // An empty page has the button in the middle instead.
      actions={!creating && keys.length > 0 && create}
    >
      {creating && <CreateKey close={() => start(false)} />}
      {!keys.length && !creating && (
        <EmptyState
          layout="page"
          icon={ShieldKeyIcon}
          heading={<h2>No API keys yet</h2>}
          actions={create}
        >
          Create one for each program that needs access.
        </EmptyState>
      )}
      <ul className="divide-y empty:hidden">
        {keys.map((key) => (
          <li key={key.id} className={row}>
            <div className="grid min-w-0 gap-space-xsmall text-sm">
              <span className="font-medium wrap-anywhere">{key.name}</span>
              <span className="font-mono text-xs break-all text-muted-foreground">
                {key.id}
              </span>
              <span className="text-muted-foreground">
                {key.roles.map((r) => r.name).join(", ") || "No roles"} ·{" "}
                {Date.parse(key.expiresAt) <= Date.now()
                  ? "Expired"
                  : "Expires"}{" "}
                {new Date(key.expiresAt).toLocaleDateString()}
              </span>
            </div>
            <ConfirmDialog
              title={"Revoke " + key.name + "?"}
              description="Programs using this key will lose access immediately."
              confirmLabel="Revoke key"
              pendingLabel="Revoking…"
              trigger={
                <Button
                  variant="destructive"
                  size="sm"
                  aria-label={`Revoke ${key.name}`}
                >
                  Revoke
                </Button>
              }
              onConfirm={() => revoke.mutateAsync({ id: key.id })}
            />
          </li>
        ))}
      </ul>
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

function RoleChoices() {
  const { q } = useModule(contract)
  const { data } = useSuspenseQuery(q.listRoleChoices.queryOptions({}))
  return (
    <fieldset className="grid gap-space-small text-sm">
      <legend className="mb-space-small font-medium">Roles</legend>
      {data.map((role) => (
        <label className="flex items-center gap-space-small" key={role.id}>
          <Checkbox name="role" value={role.id} aria-label={role.name} />
          {role.name}
        </label>
      ))}
      <p className="text-muted-foreground">
        Without roles the key has no permissions.
      </p>
    </fieldset>
  )
}

function RoleChoicesSkeleton() {
  return (
    <SkeletonGroup label="Loading roles…">
      <div className="grid gap-space-small text-sm">
        <p className="mb-space-small font-medium">Roles</p>
        {["w-28", "w-20", "w-24"].map((width) => (
          <p key={width} className="flex items-center gap-space-small">
            <SkeletonText className="size-4" />
            <SkeletonText className={width} />
          </p>
        ))}
        <p className="text-muted-foreground">
          Without roles the key has no permissions.
        </p>
      </div>
    </SkeletonGroup>
  )
}

/** Stays the same function, so a refresh doesn't take the focus back. */
const focusOnce = (element: HTMLElement | null) => element?.focus()

function CreateKey({ close }: { close: () => void }) {
  const { api, id } = useModule(contract)
  const client = useQueryClient()
  const [secret, setSecret] = useState("")
  const [pending, busy] = useState(false)
  const [error, report] = useState("")
  async function issue(form: HTMLFormElement) {
    if (pending) return
    const data = new FormData(form)
    const days = data.get("days")
    const parsed = api.createApiKey.definition.input.safeParse({
      name: data.get("name"),
      roleIds: data.getAll("role"),
      expiresInDays: days ? Number(days) : undefined,
    })
    if (!parsed.success) {
      report(parsed.error.issues[0].message)
      return
    }
    busy(true)
    try {
      // Keep the one-time credential out of both TanStack caches.
      const result = await api.createApiKey(parsed.data)
      setSecret(result.data.key)
      void client.invalidateQueries({ queryKey: [id] })
    } catch (err) {
      report(err instanceof Error ? err.message : "Could not create a key.")
    } finally {
      busy(false)
    }
  }
  if (secret)
    return (
      <section className="grid justify-items-start gap-space-medium rounded-lg border p-space-large text-sm">
        <h2 ref={focusOnce} tabIndex={-1} className="font-medium outline-none">
          Save your key now
        </h2>
        <p>
          This is the only time the full key appears. Store it in a secret
          manager.
        </p>
        <code className="max-w-full break-all select-all">{secret}</code>
        <Button onClick={close}>Done</Button>
      </section>
    )
  return (
    <form
      className="grid max-w-xl gap-space-large rounded-lg border p-space-large"
      onSubmit={(e) => {
        e.preventDefault()
        void issue(e.currentTarget)
      }}
    >
      <LabelledInput
        label="Key name"
        name="name"
        autoFocus
        required
        maxLength={100}
        autoComplete="off"
      />
      <LabelledInput
        label="Lifetime in days"
        name="days"
        type="number"
        min={1}
        hint="Leave blank to use the app limit."
      />
      <Suspense fallback={<RoleChoicesSkeleton />}>
        <RoleChoices />
      </Suspense>
      {error && (
        <p role="alert" className="text-sm text-error">
          {error}
        </p>
      )}
      <div className="flex gap-space-small">
        <Button type="submit" disabled={pending}>
          {pending ? "Creating…" : "Create key"}
        </Button>
        <Button
          disabled={pending}
          type="button"
          variant="outline"
          onClick={close}
        >
          Cancel
        </Button>
      </div>
    </form>
  )
}
