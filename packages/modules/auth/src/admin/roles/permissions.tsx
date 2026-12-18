import { UnsavedChanges, useModule } from "@def9/admin-kit"
import { Checkbox } from "@def9/ui/components/checkbox"
import { useMutation } from "@tanstack/react-query"
import { useId, useState } from "react"

import { contract } from "../../contract.ts"
import { manageRolesPermission } from "../../roles.ts"
import {
  groupPermissions,
  humanize,
  permissionLabel,
  type PermissionInfo,
  type PermissionSet,
} from "./grouping.ts"

type EditorProps = {
  roleId: string
  installed: readonly PermissionInfo[]
  granted: readonly string[]
  /** Whether the role must keep auth:roles.manage, as system_admin does. */
  keepsManage: boolean
}

/**
 * Checkboxes for every installed permission, by module and resource. Changes
 * wait in a bar until they're saved, which replaces what the role grants.
 */
export function PermissionEditor(props: EditorProps) {
  const { roleId, installed, keepsManage } = props
  const { q } = useModule(contract)
  const [saved, setSaved] = useState(() => new Set(props.granted))
  const [chosen, setChosen] = useState(saved)
  const save = useMutation(q.setRolePermissions.mutationOptions())
  const locked = (name: string) => keepsManage && name === manageRolesPermission

  const known = new Set(installed.map(({ name }) => name))
  // Grants of a module that is no longer installed stay until removed.
  const orphans = [...chosen].filter((name) => !known.has(name))
  const changes =
    [...chosen].filter((name) => !saved.has(name)).length +
    [...saved].filter((name) => !chosen.has(name)).length

  function toggle(names: readonly string[], on: boolean) {
    setChosen((current) => {
      const next = new Set(current)
      for (const name of names) {
        if (locked(name)) continue
        if (on) next.add(name)
        else next.delete(name)
      }
      return next
    })
  }

  async function submit() {
    const result = await save.mutateAsync({
      id: roleId,
      permissions: [...chosen],
    })
    const next = new Set(result.permissions)
    setSaved(next)
    setChosen(next)
  }

  return (
    <div className="grid gap-space-xlarge">
      {groupPermissions(installed).map(({ module, sets }) => (
        <ModuleSection
          key={module}
          module={module}
          sets={sets}
          chosen={chosen}
          locked={locked}
          onToggle={toggle}
        />
      ))}
      {orphans.length ? (
        <section className="grid gap-space-small">
          <h2 className="text-sm font-semibold">Not installed</h2>
          <p className="max-w-prose text-sm text-pretty text-muted-foreground">
            The role still grants these, but no installed module declares them.
          </p>
          <div className="rounded-lg border px-space-medium">
            <PermissionSetRow
              set={{
                resource: "",
                permissions: orphans.map((name) => ({ name, description: "" })),
              }}
              chosen={chosen}
              locked={locked}
              onToggle={toggle}
            />
          </div>
        </section>
      ) : null}
      {changes || save.error ? (
        <UnsavedChanges
          count={changes}
          error={save.error?.message}
          saving={save.isPending}
          saveLabel="Save permissions"
          onDiscard={() => {
            save.reset()
            setChosen(saved)
          }}
          onSave={() => void submit().catch(() => {})}
        />
      ) : null}
    </div>
  )
}

type GroupProps = {
  chosen: ReadonlySet<string>
  locked: (name: string) => boolean
  onToggle: (names: readonly string[], on: boolean) => void
}

function ModuleSection({
  module,
  sets,
  ...group
}: GroupProps & { module: string; sets: PermissionSet[] }) {
  const id = useId()
  const names = sets.flatMap(({ permissions }) =>
    permissions.map(({ name }) => name)
  )
  const count = names.filter((name) => group.chosen.has(name)).length
  return (
    <section aria-labelledby={id} className="grid gap-space-small">
      <div className="flex items-baseline justify-between gap-space-medium">
        <h2 id={id} className="text-sm font-semibold">
          {humanize(module)}
        </h2>
        <p className="text-xs text-muted-foreground tabular-nums">
          {count} of {names.length}
        </p>
      </div>
      <div className="divide-y rounded-lg border px-space-medium">
        {sets.map((set) => (
          <PermissionSetRow key={set.resource} set={set} {...group} />
        ))}
      </div>
    </section>
  )
}

/** One resource's permissions, with a checkbox that sets them all. */
function PermissionSetRow({
  set,
  chosen,
  locked,
  onToggle,
}: GroupProps & { set: PermissionSet }) {
  const id = useId()
  const names = set.permissions.map(({ name }) => name)
  const free = names.filter((name) => !locked(name))
  const on = names.filter((name) => chosen.has(name)).length
  return (
    <div
      role="group"
      aria-labelledby={set.resource ? id : undefined}
      className="grid gap-space-small py-space-medium @2xl/main:grid-cols-[11rem_minmax(0,1fr)] @2xl/main:gap-space-large"
    >
      {set.resource ? (
        <label className="flex h-fit items-center gap-space-small text-sm font-medium">
          <Checkbox
            checked={on === names.length}
            indeterminate={on > 0 && on < names.length}
            disabled={!free.length}
            onCheckedChange={(checked) => onToggle(free, checked)}
            aria-label={`All ${humanize(set.resource)} permissions`}
          />
          <span id={id}>{humanize(set.resource)}</span>
        </label>
      ) : null}
      <ul
        className={
          set.resource
            ? "grid gap-space-xsmall @2xl/main:col-start-2"
            : "grid gap-space-xsmall @2xl/main:col-span-full"
        }
      >
        {set.permissions.map((permission) => (
          <li key={permission.name}>
            <PermissionRow
              permission={permission}
              checked={chosen.has(permission.name)}
              locked={locked(permission.name)}
              onToggle={onToggle}
            />
          </li>
        ))}
      </ul>
    </div>
  )
}

function PermissionRow({
  permission,
  checked,
  locked,
  onToggle,
}: {
  permission: PermissionInfo
  checked: boolean
  locked: boolean
  onToggle: GroupProps["onToggle"]
}) {
  return (
    <label className="group/row flex items-start gap-space-small rounded-md py-space-xsmall text-sm has-disabled:cursor-not-allowed">
      <span className="flex h-5 items-center">
        <Checkbox
          checked={checked}
          disabled={locked}
          onCheckedChange={(on) => onToggle([permission.name], on)}
        />
      </span>
      <span className="grid min-w-0 flex-1 @md/main:flex @md/main:flex-wrap @md/main:items-baseline @md/main:gap-x-space-small">
        <span className="font-medium">{permissionLabel(permission)}</span>
        {permission.description ? (
          <span className="text-muted-foreground">
            {permission.description}
          </span>
        ) : null}
        {locked ? (
          <span className="text-muted-foreground">
            · system_admin always keeps this
          </span>
        ) : null}
        <code className="font-mono text-xs text-muted-foreground @md/main:ml-auto">
          {permission.name}
        </code>
      </span>
    </label>
  )
}
