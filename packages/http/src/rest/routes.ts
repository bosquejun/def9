import type { ModuleRunner } from "def9/server"
import { z } from "zod"

const apiPrefix = "/api/v1"
const pathSegmentSchema = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)

function generatedOperationPath(name: string) {
  return pathSegmentSchema.parse(
    name
      .replace(/([A-Z]+)([A-Z][a-z])/g, "$1-$2")
      .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
      .replaceAll("_", "-")
      .toLowerCase()
  )
}

export type RestMethod = ReturnType<ModuleRunner["operationMethod"]>
export type RestRoute = { method: RestMethod; path: string }

/** Maps each operation to its REST pathname and method under the module prefix. */
export function createRouteTable(runner: ModuleRunner) {
  pathSegmentSchema.parse(runner.id)
  const segment = runner.apiBaseSegment ?? runner.collectionName
  const prefix = `${apiPrefix}/${pathSegmentSchema.parse(segment)}`
  const operations = new Map<string, Map<string, string>>()
  const routes: RestRoute[] = []
  for (const name of runner.operationNames) {
    const method = runner.operationMethod(name)
    const declaredPath = runner.operationDefinition(name)?.path
    const path =
      declaredPath === "/{id}"
        ? "/:id"
        : (declaredPath ?? `/${generatedOperationPath(name)}`)
    const pathname = path === "/" ? prefix : `${prefix}${path}`
    const methods = operations.get(pathname) ?? new Map<string, string>()
    if (methods.has(method)) {
      throw new Error(`Duplicate REST route: ${method} ${pathname}`)
    }
    methods.set(method, name)
    operations.set(pathname, methods)
    routes.push({ method, path })
  }
  const itemPath = `${prefix}/:id`
  return { prefix, itemPath, operations, routes }
}

export type RouteTable = ReturnType<typeof createRouteTable>
