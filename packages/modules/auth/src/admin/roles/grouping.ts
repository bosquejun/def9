/** A permission as the installed modules declare it. */
export type PermissionInfo = {
  name: string
  description: string
  label?: string | undefined
  /** Set in an app with organizations, where "app" counts nowhere inside one. */
  scope?: "app" | "tenant" | undefined
  /** Set when a module marked it as safe for visitors. */
  visitors?: true | undefined
  /** Set inside an organization: whether the viewer may put it in a role. */
  grantable?: boolean | undefined
}

export type PermissionSet = {
  /** The part before the dot, such as items in feedback:items.create. */
  resource: string
  permissions: PermissionInfo[]
}

export type PermissionModule = {
  /** The module ID, the part before the colon. */
  module: string
  sets: PermissionSet[]
}

const acronyms = new Set(["api", "id", "url", "ip"])

/** Turns an ID such as apiKeys or api-keys into "API keys". */
export function humanize(id: string) {
  const words = id
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((word) => word.toLowerCase())
  return words
    .map((word, index) => {
      if (acronyms.has(word)) return word.toUpperCase()
      return index === 0 ? word[0].toUpperCase() + word.slice(1) : word
    })
    .join(" ")
}

/** What a row calls a permission: its label, or the action in its name. */
export function permissionLabel({ name, label }: PermissionInfo) {
  if (label) return label
  const action = name.slice(name.lastIndexOf(".") + 1)
  return humanize(action.slice(action.indexOf(":") + 1))
}

/**
 * Sorts permissions by module, then by the resource they act on, keeping
 * the order each module declares them in.
 */
export function groupPermissions(
  permissions: readonly PermissionInfo[]
): PermissionModule[] {
  const modules = new Map<string, Map<string, PermissionInfo[]>>()
  for (const permission of permissions) {
    const colon = permission.name.indexOf(":")
    const module = permission.name.slice(0, colon)
    const rest = permission.name.slice(colon + 1)
    const dot = rest.lastIndexOf(".")
    const resource = dot === -1 ? "" : rest.slice(0, dot)
    const sets = modules.get(module) ?? new Map<string, PermissionInfo[]>()
    modules.set(module, sets)
    sets.set(resource, [...(sets.get(resource) ?? []), permission])
  }
  return [...modules]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([module, sets]) => ({
      module,
      sets: [...sets].map(([resource, permissions]) => ({
        resource,
        permissions,
      })),
    }))
}
