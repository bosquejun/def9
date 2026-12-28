import { UnsavedChanges, useModule } from "@def9/admin-kit"
import { Icon } from "@def9/ui/components/icon"
import { LockIcon } from "@hugeicons/core-free-icons"
import { useMutation } from "@tanstack/react-query"
import { useState } from "react"

import { contract } from "../../contract.ts"
import { keptBySystemAdmin } from "../../roles.ts"
import type { PermissionInfo } from "./grouping.ts"
import { PermissionChecklist } from "./permission-checklist.tsx"

type EditorProps = {
  roleId: string
  installed: readonly PermissionInfo[]
  granted: readonly string[]
  /** Whether the role is system_admin, which keeps some permissions locked on. */
  keepsAccess: boolean
  /** Why the viewer can't change the role, if so. */
  fixed?: string | undefined
}

/**
 * The permission checklist for a role that exists. Changes are marked where
 * they are and wait in a bar until they're saved, which replaces what the
 * role grants.
 */
export function PermissionEditor(props: EditorProps) {
  const { roleId, installed, keepsAccess, fixed } = props
  const { q } = useModule(contract)
  const [saved, setSaved] = useState(() => new Set(props.granted))
  const [chosen, setChosen] = useState(saved)
  // Grants saved here or elsewhere replace the choices, and keep the filter,
  // the open sections and the keyboard's place.
  const [granted, setGranted] = useState(props.granted)
  if (granted.join() !== props.granted.join()) {
    const next = new Set(props.granted)
    setGranted(props.granted)
    setSaved(next)
    setChosen(next)
  }
  const save = useMutation(q.setRolePermissions.mutationOptions())
  const ungrantable = new Set(
    installed
      .filter(({ grantable }) => grantable === false)
      .map(({ name }) => name)
  )
  const locked = (name: string) =>
    fixed !== undefined ||
    ungrantable.has(name) ||
    (keepsAccess && keptBySystemAdmin.includes(name))
  const changes =
    [...chosen].filter((name) => !saved.has(name)).length +
    [...saved].filter((name) => !chosen.has(name)).length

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
      <PermissionChecklist
        installed={installed}
        chosen={chosen}
        saved={saved}
        locked={locked}
        lockLabel={
          fixed
            ? undefined
            : keepsAccess
              ? "Always kept"
              : "You don\u2019t have it"
        }
        onToggle={(names, on) =>
          setChosen((current) => toggled(current, names, on, locked))
        }
        note={
          fixed || keepsAccess ? (
            <p className="flex items-center gap-space-small text-pretty text-muted-foreground">
              <Icon icon={LockIcon} className="size-3.5 shrink-0" />
              {fixed ??
                "Permissions marked always kept stay on, so someone can always open the admin and manage roles."}
            </p>
          ) : null
        }
      />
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

/** The chosen permissions with these turned on or off, leaving locked ones. */
export function toggled(
  current: ReadonlySet<string>,
  names: readonly string[],
  on: boolean,
  locked: (name: string) => boolean = () => false
) {
  const next = new Set(current)
  for (const name of names) {
    if (locked(name)) continue
    if (on) next.add(name)
    else next.delete(name)
  }
  return next
}
