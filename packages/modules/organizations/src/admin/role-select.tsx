import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@def9/ui/components/select"

import { useRoles } from "./roles.ts"

/** Picks one of the app's roles. Without access to their names, it shows the ID. */
export function RoleSelect({
  id,
  value,
  disabled = false,
  label,
  className,
  onChange,
}: {
  id?: string
  value: string | null
  disabled?: boolean
  /** Names the control for screen readers when no label points at it. */
  label?: string
  className?: string
  onChange: (roleId: string) => void
}) {
  const { roles, isPending, nameOf } = useRoles()
  const items = roles.map((role) => ({ value: role.id, label: role.name }))
  // The current role stays listed, even when the names can't be read.
  if (value && !roles.some((role) => role.id === value)) {
    items.push({ value, label: nameOf(value) })
  }
  return (
    <Select
      items={items}
      value={value}
      disabled={disabled || isPending}
      onValueChange={(next) => {
        if (next) onChange(String(next))
      }}
    >
      <SelectTrigger id={id} aria-label={label} className={className}>
        <SelectValue
          placeholder={isPending ? "Loading roles…" : "Choose a role"}
        />
      </SelectTrigger>
      <SelectContent>
        {items.map((item) => (
          <SelectItem key={item.value} value={item.value}>
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
