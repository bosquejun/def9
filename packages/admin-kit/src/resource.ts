import type { Grants } from "./context.ts"
import type { Contract, Resource, ResourceOperationName } from "@def9/core"

/** An operation with no tenant declaration cannot use tenant role grants. */
export function permitted(
  resource: Resource,
  action: ResourceOperationName,
  id: string,
  grants: Grants,
  tenant: string | null
) {
  const op = resource.operations[action]
  if (!op || (op.tenant === "required" && !tenant)) return false
  const scope = op.tenant && tenant ? grants.current : grants.global
  return typeof op.auth === "string" || scope.includes(id + ":" + op.auth.name)
}

export function resourceOf(contract: Contract, name: string): Resource {
  const entry = contract.operations[name]
  if (
    !entry ||
    !("kind" in entry) ||
    entry.kind !== "resource" ||
    !entry.operations.list
  )
    throw new Error("Expected a resource with a list operation for " + name)
  return entry
}

export type ResourceView = "list" | "get" | "create"

export function resourcePath(to: string, view: ResourceView) {
  if (view === "list") return to
  return (to === "/" ? "" : to) + (view === "create" ? "/new" : "/$id")
}
