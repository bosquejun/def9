import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@def9/ui/components/select"

import type { Roles } from "./roles.ts"

/** Picks one of the roles the caller may give. */
export function RoleSelect({
  roles,
  id,
  value,
  disabled = false,
  label,
  className,
  onChange,
}: {
  roles: Roles
  id?: string
  value: string | null
  disabled?: boolean
  /** Names the control for screen readers when no label points at it. */
  label?: string
  className?: string
  onChange: (roleId: string) => void
}) {
  const { choices, isPending, nameOf } = roles
  const items = choices.map((role) => ({ value: role.id, label: role.name }))
  // The current role stays listed, even when it was deleted.
  if (value && !choices.some((role) => role.id === value)) {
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
